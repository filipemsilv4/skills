#!/usr/bin/env node
import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync } from "node:fs";
import { pathToFileURL } from "node:url";

export const MARKER_OPENING = "<!-- agent-review ";
const MARKER_INJECTION_RE = /<!--\s*agent-review\b/i;
const MARKER_LINE_RE = /<!-- agent-review ([^>]*?) -->\s*$/;
const SHA_RE = /^[0-9a-f]{7,40}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PATCH_ID_RE = /^[0-9a-f]{40}$/;
const TRUSTED_ASSOCIATIONS = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

const USAGE = [
  "Usage:",
  "  node review-posts.mjs schema",
  "  node review-posts.mjs post <pr> <round.json> [--dry-run] [--allow-failed-checks \"<reason>\"]",
  "  node review-posts.mjs reply <pr> <replies.json> [--dry-run]",
  "  node review-posts.mjs status <pr>",
].join("\n");

const SEVERITIES = {
  critical: {
    color: "82071E",
    tip: "Data loss, security exposure, or broken release. Blocks merge.",
  },
  high: {
    color: "CF222E",
    tip: "Wrong behavior on a reachable path. Blocks merge.",
  },
  medium: {
    color: "BC4C00",
    tip: "Edge-case defect or standards gap with real cost. Blocks merge until fixed or deferred to a follow-up issue.",
  },
};

const STATUSES = {
  fixed: {
    name: "FIXED",
    color: "1A7F37",
    tip: "Fixed on this branch in the linked commit.",
  },
  followup: {
    name: "FOLLOW-UP",
    color: "0969DA",
    tip: "Deferred to the linked issue.",
  },
  declined: {
    name: "DECLINED",
    color: "6E7781",
    tip: "Not changed; the reply explains why.",
  },
  reopened: {
    name: "REOPENED",
    color: "BC4C00",
    tip: "Reviewer found the fix incomplete.",
  },
};

// --- Formatting helpers ---

function shieldEncode(part) {
  return encodeURIComponent(String(part).replace(/-/g, "--").replace(/_/g, "__"));
}

function badgeUrl(message, color, label) {
  if (label) {
    return `https://img.shields.io/badge/${shieldEncode(label.text)}-${shieldEncode(message)}-${color}?style=flat-square&labelColor=${label.color}`;
  }
  return `https://img.shields.io/badge/${shieldEncode(message)}-${color}?style=flat-square`;
}

function badgeImg(alt, title, src, align) {
  const attrs = align ? `align="${align}" ` : "";
  return `<img ${attrs}alt="${alt}" title="${title}" src="${src}">`;
}

function severityImg(severity, align, axis) {
  const meta = SEVERITIES[severity];
  const upper = severity.toUpperCase();
  const src = axis
    ? badgeUrl(upper, meta.color, { text: axis, color: "57606A" })
    : badgeUrl(upper, meta.color);
  const alt = axis ? `${upper} · ${axis}` : upper;
  return badgeImg(alt, `${upper}: ${meta.tip}`, src, align);
}

function statusImg(context, status, ref) {
  const meta = STATUSES[status];
  const img = badgeImg(
    meta.name,
    `${meta.name}: ${meta.tip}`,
    badgeUrl(meta.name, meta.color),
    "right",
  );
  if (status === "fixed" && ref) {
    return `<a href="https://github.com/${context.repo}/commit/${ref}">${img}</a>`;
  }
  if (status === "followup" && ref) {
    return `<a href="https://github.com/${context.repo}/issues/${ref}">${img}</a>`;
  }
  return img;
}

export function formatAgentLabel(agent) {
  if (!agent) return "AI reviewer";
  const parts = [agent.model];
  if (agent.effort) parts.push(`${agent.effort} effort`);
  if (agent.harness) parts.push(agent.harness);
  return parts.join(" · ");
}

function byline(agent, rightHtml) {
  return `${rightHtml}<sub><strong>${formatAgentLabel(agent)}</strong></sub>`;
}

export function marker(fields) {
  const pairs = Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([key, value]) => `${key}=${value}`);
  return `${MARKER_OPENING}${pairs.join(" ")} -->`;
}

export function readMarker(body) {
  if (typeof body !== "string") return null;
  const occurrences = body.split(MARKER_OPENING).length - 1;
  if (occurrences !== 1) return null;
  const match = MARKER_LINE_RE.exec(body);
  if (!match?.[1]) return null;
  const fields = {};
  for (const pair of match[1].trim().split(/\s+/)) {
    const eq = pair.indexOf("=");
    if (eq <= 0) continue;
    fields[pair.slice(0, eq)] = pair.slice(eq + 1);
  }
  return fields;
}

function fenced(lang, content) {
  const runs = String(content).match(/`+/g) ?? [];
  const longest = runs.reduce((max, run) => Math.max(max, run.length), 0);
  const fence = "`".repeat(Math.max(3, longest + 1));
  return `${fence}${lang}\n${content}\n${fence}`;
}

function proofBlock({ command, output }, after) {
  const blocks = [fenced("sh", command), fenced("text", output)];
  if (after) blocks.push(after);
  return `<details><summary>Proof</summary>\n\n${blocks.join("\n\n")}\n\n</details>`;
}

export function findingBody(round, entry) {
  const right = severityImg(entry.severity, "right", entry.axis);
  const parts = [
    byline(round.reviewer, right),
    `**${entry.title}**`,
    entry.body,
    proofBlock(entry.proof, `**Expected:** ${entry.proof.expected}`),
  ];
  if (entry.suggestion) {
    parts.push(fenced("suggestion", entry.suggestion.join("\n")));
  }
  if (entry.fix) {
    parts.push(`**Fix:** ${entry.fix}`);
  }
  parts.push(
    marker({
      v: 1,
      kind: "finding",
      id: entry.id,
      severity: entry.severity,
      axis: entry.axis,
      round: round.round,
    }),
  );
  return parts.join("\n\n");
}

export function replyBody(context, author, entry) {
  let lead = "Reopened.";
  let ref;
  if (entry.status === "fixed") {
    lead = `Fixed in \`${entry.commit.slice(0, 7)}\`.`;
    ref = entry.commit;
  } else if (entry.status === "followup") {
    lead = `Moved to #${entry.issue}.`;
    ref = String(entry.issue);
  } else if (entry.status === "declined") {
    lead = "Kept as is.";
  }

  const parts = [
    byline(author, statusImg(context, entry.status, ref)),
    `${lead} ${entry.text}`,
  ];
  if (entry.proof) parts.push(proofBlock(entry.proof));
  parts.push(
    marker({
      v: 1,
      kind: "reply",
      id: entry.finding,
      status: entry.status,
      ...(ref ? { ref } : {}),
    }),
  );
  return parts.join("\n\n");
}

export function summaryBody(context, posted, links) {
  const count = posted.findings.length;
  const verdictText = count === 0 ? "CLEAR" : `${count} BLOCKING`;
  const verdictColor = count === 0 ? STATUSES.fixed.color : SEVERITIES.high.color;
  const right = badgeImg(
    `Round ${posted.round} · ${verdictText}`,
    `Round ${posted.round}: ${verdictText}`,
    badgeUrl(verdictText, verdictColor, {
      text: `ROUND ${posted.round}`,
      color: "424A53",
    }),
    "right",
  );
  const compare = `https://github.com/${context.repo}/compare/${posted.base}...${posted.head}`;
  const range = `[\`${posted.base.slice(0, 7)}…${posted.head.slice(0, 7)}\`](${compare})`;
  const headline =
    count === 0
      ? posted.round > 1
        ? "**No new findings.**"
        : "**No findings.**"
      : `**${count} blocking ${count === 1 ? "finding" : "findings"}.**`;

  const parts = [
    `${byline(posted.reviewer, right)}\n> <sub>Written by an AI agent and posted through ${context.owner}'s GitHub account. Not a comment from ${context.owner}.</sub>`,
    `${headline} Standards and spec review of ${range}.`,
  ];

  if (posted.checksNote) parts.push(`**Checks:** ${posted.checksNote}`);
  if (posted.checksOverrideReason) {
    parts.push(`**Check override:** ${posted.checksOverrideReason}`);
  }

  if (count > 0) {
    const lines = posted.findings.map((entry) => {
      const file = entry.path.split("/").pop();
      const sideNote = entry.side === "LEFT" ? " (deleted)" : "";
      const url = links.get(entry.id) ?? "#";
      return `- ${severityImg(entry.severity, "absmiddle")} [${entry.title}](${url}) · \`${file}:${entry.line}\`${sideNote}`;
    });
    parts.push(lines.join("\n"));
  }

  const reviewerKey = encodeURIComponent(formatAgentLabel(posted.reviewer));
  parts.push(
    marker({
      v: 1,
      kind: "summary",
      round: posted.round,
      verdict: count === 0 ? "clear" : "blocking",
      base: posted.base,
      head: posted.head,
      reviewer: reviewerKey,
      ...(posted.patchId && PATCH_ID_RE.test(posted.patchId)
        ? { patch_id: posted.patchId }
        : {}),
    }),
  );
  return parts.join("\n\n");
}

// --- Validation ---

function requireNonEmptyString(value, field) {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(`Invalid input: ${field} must be a non-empty string.`);
  }
  return value.trim();
}

function requirePositiveInt(value, field) {
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`Invalid input: ${field} must be a positive integer.`);
  }
  return value;
}

function validateAgent(agent, field, required) {
  if (agent === undefined || agent === null) {
    if (required) throw new Error(`Invalid input: ${field} is required.`);
    return undefined;
  }
  if (typeof agent !== "object" || Array.isArray(agent)) {
    throw new Error(`Invalid input: ${field} must be an object.`);
  }
  const model = requireNonEmptyString(agent.model, `${field}.model`);
  const effort =
    agent.effort !== undefined
      ? requireNonEmptyString(agent.effort, `${field}.effort`)
      : undefined;
  const harness =
    agent.harness !== undefined
      ? requireNonEmptyString(agent.harness, `${field}.harness`)
      : undefined;
  return { model, ...(effort ? { effort } : {}), ...(harness ? { harness } : {}) };
}

function validateProof(proof, field, requireExpected) {
  if (!proof || typeof proof !== "object" || Array.isArray(proof)) {
    throw new Error(`Invalid input: ${field} must be an object.`);
  }
  const command = requireNonEmptyString(proof.command, `${field}.command`);
  const output = requireNonEmptyString(proof.output, `${field}.output`);
  if (!requireExpected) return { command, output };
  const expected = requireNonEmptyString(proof.expected, `${field}.expected`);
  return { command, output, expected };
}

export function refuseMarkers(input) {
  if (MARKER_INJECTION_RE.test(JSON.stringify(input))) {
    throw new Error(
      'Input contains the reserved review marker opening ("<!-- agent-review"). Name it without the HTML comment opening. Nothing was posted.',
    );
  }
}

export function validateRound(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid round JSON: expected an object.");
  }
  refuseMarkers(input);
  const round = requirePositiveInt(input.round, "round");
  const reviewer = validateAgent(input.reviewer, "reviewer", true);
  const base =
    input.base !== undefined ? requireNonEmptyString(input.base, "base") : undefined;
  const head = requireNonEmptyString(input.head, "head");
  if (base && !SHA_RE.test(base)) throw new Error("Invalid input: base must be a commit SHA.");
  if (!SHA_RE.test(head)) throw new Error("Invalid input: head must be a commit SHA.");
  if (!Array.isArray(input.findings)) {
    throw new Error("Invalid input: findings must be an array.");
  }

  const seenIds = new Set();
  const findings = input.findings.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Invalid input: findings[${index}] must be an object.`);
    }
    const id = requireNonEmptyString(entry.id, `findings[${index}].id`);
    if (!SLUG_RE.test(id)) {
      throw new Error(`Invalid input: findings[${index}].id must be kebab-case (${id}).`);
    }
    if (seenIds.has(id)) {
      throw new Error(`Invalid input: duplicate finding id "${id}".`);
    }
    seenIds.add(id);

    if (!(entry.severity in SEVERITIES)) {
      throw new Error(
        `Invalid input: findings[${index}].severity must be critical, high, or medium.`,
      );
    }
    if (entry.axis !== "standards" && entry.axis !== "spec") {
      throw new Error(`Invalid input: findings[${index}].axis must be standards or spec.`);
    }
    const side = entry.side ?? "RIGHT";
    if (side !== "LEFT" && side !== "RIGHT") {
      throw new Error(`Invalid input: findings[${index}].side must be LEFT or RIGHT.`);
    }
    const path = requireNonEmptyString(entry.path, `findings[${index}].path`);
    const line = requirePositiveInt(entry.line, `findings[${index}].line`);
    const startLine =
      entry.startLine !== undefined
        ? requirePositiveInt(entry.startLine, `findings[${index}].startLine`)
        : undefined;
    if (startLine !== undefined && startLine > line) {
      throw new Error(`Invalid input: findings[${index}].startLine must be <= line.`);
    }
    const title = requireNonEmptyString(entry.title, `findings[${index}].title`);
    const body = requireNonEmptyString(entry.body, `findings[${index}].body`);
    const fix =
      entry.fix !== undefined ? requireNonEmptyString(entry.fix, `findings[${index}].fix`) : undefined;
    let suggestion;
    if (entry.suggestion !== undefined) {
      if (
        !Array.isArray(entry.suggestion) ||
        entry.suggestion.length === 0 ||
        !entry.suggestion.every((lineText) => typeof lineText === "string")
      ) {
        throw new Error(
          `Invalid input: findings[${index}].suggestion must be a non-empty array of strings.`,
        );
      }
      suggestion = entry.suggestion;
    }
    if (!fix && !suggestion) {
      throw new Error(`Invalid input: findings[${index}] needs a fix or suggestion.`);
    }
    const proof = validateProof(entry.proof, `findings[${index}].proof`, true);
    return {
      id,
      severity: entry.severity,
      axis: entry.axis,
      side,
      path,
      line,
      ...(startLine !== undefined ? { startLine } : {}),
      title,
      body,
      ...(fix ? { fix } : {}),
      ...(suggestion ? { suggestion } : {}),
      proof,
    };
  });

  return {
    round,
    reviewer,
    ...(base ? { base } : {}),
    head,
    findings,
  };
}

export function validateReplies(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid replies JSON: expected an object.");
  }
  refuseMarkers(input);
  const author = validateAgent(input.author, "author", false);
  if (!Array.isArray(input.replies) || input.replies.length === 0) {
    throw new Error("Invalid input: replies must be a non-empty array.");
  }
  const replies = input.replies.map((entry, index) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error(`Invalid input: replies[${index}] must be an object.`);
    }
    const status = entry.status;
    if (!(status in STATUSES)) {
      throw new Error(
        `Invalid input: replies[${index}].status must be fixed, followup, declined, or reopened.`,
      );
    }
    const finding = requireNonEmptyString(entry.finding, `replies[${index}].finding`);
    const text = requireNonEmptyString(entry.text, `replies[${index}].text`);
    if (status === "fixed") {
      const commit = requireNonEmptyString(entry.commit, `replies[${index}].commit`);
      if (!SHA_RE.test(commit)) {
        throw new Error(`Invalid input: replies[${index}].commit must be a commit SHA.`);
      }
      const proof = validateProof(entry.proof, `replies[${index}].proof`, false);
      return { status, finding, commit, text, proof };
    }
    if (status === "followup") {
      const issue = requirePositiveInt(entry.issue, `replies[${index}].issue`);
      return { status, finding, issue, text };
    }
    if (status === "declined") {
      const proof =
        entry.proof !== undefined
          ? validateProof(entry.proof, `replies[${index}].proof`, false)
          : undefined;
      return { status, finding, text, ...(proof ? { proof } : {}) };
    }
    return { status, finding, text };
  });
  return { ...(author ? { author } : {}), replies };
}

// --- Diff hunk parsing & validation ---

export function parsePatchLines(patch) {
  const left = new Set();
  const right = new Set();
  if (typeof patch !== "string" || !patch.trim()) return { left, right };
  let oldLine = 0;
  let newLine = 0;
  for (const raw of patch.split("\n")) {
    const hunk = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(raw);
    if (hunk) {
      oldLine = Number(hunk[1]);
      newLine = Number(hunk[2]);
      continue;
    }
    if (raw.startsWith("\\")) continue;
    if (raw.startsWith("-")) {
      left.add(oldLine);
      oldLine += 1;
    } else if (raw.startsWith("+")) {
      right.add(newLine);
      newLine += 1;
    } else {
      left.add(oldLine);
      right.add(newLine);
      oldLine += 1;
      newLine += 1;
    }
  }
  return { left, right };
}

function nearestLine(validLines, target) {
  let best;
  let bestDist = Infinity;
  for (const n of validLines) {
    const d = Math.abs(n - target);
    if (d < bestDist) {
      bestDist = d;
      best = n;
    }
  }
  return best;
}

export function validateFindingsAgainstFiles(findings, prFiles) {
  const byPath = new Map();
  for (const file of prFiles) {
    byPath.set(file.filename, file);
    if (file.previous_filename) byPath.set(file.previous_filename, file);
  }
  const skipped = [];
  for (const entry of findings) {
    const file = byPath.get(entry.path);
    if (!file) {
      throw new Error(
        `Finding "${entry.id}" targets "${entry.path}", which is not in this PR's diff. Anchor the finding to the nearest related changed line in the diff and name "${entry.path}:${entry.line}" in the body. Nothing was posted.`,
      );
    }
    if (typeof file.patch !== "string") {
      skipped.push(entry.path);
      continue;
    }
    const { left, right } = parsePatchLines(file.patch);
    const valid = entry.side === "LEFT" ? left : right;
    for (const target of entry.startLine ? [entry.startLine, entry.line] : [entry.line]) {
      if (!valid.has(target)) {
        const hint = nearestLine(valid, target);
        const hintText =
          hint !== undefined
            ? ` Nearest valid ${entry.side} line in the diff is ${hint}.`
            : ` File has no valid ${entry.side} lines in the diff.`;
        throw new Error(
          `Finding "${entry.id}" targets ${entry.path}:${target} (${entry.side}), which is outside the PR diff hunks.${hintText} Anchor to a changed line and state the exact location in the body. Nothing was posted.`,
        );
      }
    }
  }
  return skipped;
}

// --- Process runners ---

export function defaultExec(program, args, options = {}) {
  const res = spawnSync(program, args, {
    cwd: options.cwd ?? process.cwd(),
    input: options.input,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  return {
    status: res.status ?? 1,
    stdout: res.stdout ?? "",
    stderr: res.stderr ?? "",
    error: res.error,
  };
}

function runGhJson(exec, args, input) {
  const res = exec("gh", args, { input });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`gh ${args.join(" ")} failed (exit ${res.status}): ${res.stderr.trim() || res.stdout.trim()}`);
  }
  return JSON.parse(res.stdout);
}

function runGhText(exec, args, input) {
  const res = exec("gh", args, { input });
  if (res.error) throw res.error;
  if (res.status !== 0) {
    throw new Error(`gh ${args.join(" ")} failed (exit ${res.status}): ${res.stderr.trim() || res.stdout.trim()}`);
  }
  return res.stdout.trim();
}

// --- Canonical pinned patch_id ---

export function computePatchId(exec, base, head) {
  const mb = exec("git", ["merge-base", base, head]);
  if (mb.status !== 0 || !mb.stdout.trim()) return undefined;
  const mergeBase = mb.stdout.trim();
  const diff = exec("git", [
    "-c",
    "diff.algorithm=myers",
    "-c",
    "diff.renames=false",
    "-c",
    "core.autocrlf=false",
    "diff",
    "--no-ext-diff",
    "--no-textconv",
    "--no-color",
    "--binary",
    "--src-prefix=a/",
    "--dst-prefix=b/",
    "-U3",
    mergeBase,
    head,
  ]);
  if (diff.status !== 0) return undefined;
  const pid = exec("git", ["patch-id", "--verbatim"], { input: diff.stdout });
  if (pid.status !== 0) return undefined;
  const hash = pid.stdout.trim().split(/\s+/)[0];
  return PATCH_ID_RE.test(hash) ? hash : undefined;
}

// --- GitHub queries & trust filtering ---

const REVIEWS_AND_THREADS_QUERY = `
query($owner:String!,$name:String!,$pr:Int!,$reviewsCursor:String,$threadsCursor:String){
  repository(owner:$owner,name:$name){
    pullRequest(number:$pr){
      reviews(first:100,after:$reviewsCursor){
        nodes{databaseId url body authorAssociation author{login}}
        pageInfo{hasNextPage endCursor}
      }
      reviewThreads(first:100,after:$threadsCursor){
        nodes{id isResolved isOutdated comments(first:1){nodes{databaseId url body}}}
        pageInfo{hasNextPage endCursor}
      }
    }
  }
}`;

export function isTrustedReview(review, viewerLogin) {
  const login = review.author?.login;
  if (viewerLogin && login && login.toLowerCase() === viewerLogin.toLowerCase()) {
    return true;
  }
  return TRUSTED_ASSOCIATIONS.has(review.authorAssociation ?? "");
}

export function isTrustedComment(comment, viewerLogin) {
  const login = comment.user?.login;
  if (viewerLogin && login && login.toLowerCase() === viewerLogin.toLowerCase()) {
    return true;
  }
  return TRUSTED_ASSOCIATIONS.has(comment.author_association ?? "");
}

function getContext(exec) {
  const repo = runGhText(exec, [
    "repo",
    "view",
    "--json",
    "nameWithOwner",
    "-q",
    ".nameWithOwner",
  ]);
  const user = runGhJson(exec, ["api", "user"]);
  const login = user.login ?? "";
  const fullName = user.name || login || "owner";
  return {
    repo,
    viewerLogin: login,
    owner: fullName.split(" ")[0] || fullName,
  };
}

function getPull(exec, pr) {
  return runGhJson(exec, [
    "pr",
    "view",
    String(pr),
    "--json",
    "number,url,headRefOid,baseRefOid,baseRefName,mergeable,mergeStateStatus",
  ]);
}

function getReviewsAndThreads(exec, repo, pr) {
  const [owner, name] = repo.split("/");
  const reviews = [];
  const threads = [];
  let reviewsCursor = null;
  let threadsCursor = null;
  let needReviews = true;
  let needThreads = true;
  const seenReviews = new Set();
  const seenThreads = new Set();

  while (needReviews || needThreads) {
    const args = [
      "api",
      "graphql",
      "-f",
      `query=${REVIEWS_AND_THREADS_QUERY}`,
      "-f",
      `owner=${owner}`,
      "-f",
      `name=${name}`,
      "-F",
      `pr=${Number(pr)}`,
    ];
    if (reviewsCursor) args.push("-f", `reviewsCursor=${reviewsCursor}`);
    if (threadsCursor) args.push("-f", `threadsCursor=${threadsCursor}`);
    const page = runGhJson(exec, args);
    const prData = page.data?.repository?.pullRequest;
    if (!prData) throw new Error(`Could not read PR #${pr} in ${repo}.`);

    if (needReviews) {
      for (const node of prData.reviews?.nodes ?? []) {
        if (node) reviews.push(node);
      }
      const pi = prData.reviews?.pageInfo;
      if (pi?.hasNextPage && pi.endCursor && !seenReviews.has(pi.endCursor)) {
        seenReviews.add(pi.endCursor);
        reviewsCursor = pi.endCursor;
      } else {
        needReviews = false;
      }
    }

    if (needThreads) {
      for (const node of prData.reviewThreads?.nodes ?? []) {
        if (!node) continue;
        const first = node.comments?.nodes?.[0];
        threads.push({
          id: node.id,
          isResolved: Boolean(node.isResolved),
          isOutdated: Boolean(node.isOutdated),
          firstCommentId: first?.databaseId,
          url: first?.url,
          body: first?.body ?? "",
        });
      }
      const pi = prData.reviewThreads?.pageInfo;
      if (pi?.hasNextPage && pi.endCursor && !seenThreads.has(pi.endCursor)) {
        seenThreads.add(pi.endCursor);
        threadsCursor = pi.endCursor;
      } else {
        needThreads = false;
      }
    }
  }

  return { reviews, threads };
}

function getPrFiles(exec, repo, pr) {
  const pages = runGhJson(exec, [
    "api",
    "--paginate",
    "--slurp",
    `repos/${repo}/pulls/${pr}/files`,
  ]);
  return Array.isArray(pages[0]) ? pages.flat() : pages;
}

function getPrComments(exec, repo, pr) {
  const pages = runGhJson(exec, [
    "api",
    "--paginate",
    "--slurp",
    `repos/${repo}/pulls/${pr}/comments`,
  ]);
  return Array.isArray(pages[0]) ? pages.flat() : pages;
}

export function inspectChecks(exec, pr) {
  const res = exec("gh", [
    "pr",
    "checks",
    String(pr),
    "--json",
    "name,bucket,state,link",
  ]);
  if (res.error) throw res.error;
  const trimmedOut = res.stdout.trim();
  if (trimmedOut.startsWith("[")) {
    const checks = JSON.parse(trimmedOut);
    const failed = checks.filter((c) => c.bucket === "fail");
    const pending = checks.filter((c) => c.bucket === "pending");
    const cancelled = checks.filter((c) => c.bucket === "cancel");
    const passing = checks.filter((c) => c.bucket === "pass");
    return {
      ok: true,
      absent: checks.length === 0,
      failed,
      pending,
      cancelled,
      passing,
      total: checks.length,
    };
  }
  const combinedErr = `${res.stderr}\n${res.stdout}`.trim();
  if (/no checks reported/i.test(combinedErr)) {
    return {
      ok: true,
      absent: true,
      failed: [],
      pending: [],
      cancelled: [],
      passing: [],
      total: 0,
    };
  }
  return {
    ok: false,
    error: combinedErr || `gh pr checks exited ${res.status}`,
    absent: false,
    failed: [],
    pending: [],
    cancelled: [],
    passing: [],
    total: 0,
  };
}

function summarizeChecksNote(checkState) {
  if (!checkState.ok) return `could not read checks (${checkState.error})`;
  if (checkState.absent) return "no CI checks reported on this PR";
  const parts = [];
  if (checkState.passing.length) parts.push(`${checkState.passing.length} passed`);
  if (checkState.pending.length) parts.push(`${checkState.pending.length} pending`);
  if (checkState.cancelled.length) parts.push(`${checkState.cancelled.length} cancelled`);
  if (checkState.failed.length) {
    parts.push(
      `${checkState.failed.length} failed (${checkState.failed.map((c) => c.name).join(", ")})`,
    );
  }
  return parts.join(", ");
}

function partitionSummaryReviews(reviews, viewerLogin) {
  const trusted = [];
  const ignoredUntrusted = [];
  for (const review of reviews) {
    const fields = readMarker(review.body);
    if (!fields || fields.kind !== "summary") continue;
    const entry = {
      databaseId: review.databaseId,
      url: review.url,
      body: review.body,
      author: review.author?.login ?? "unknown",
      authorAssociation: review.authorAssociation ?? "NONE",
      round: Number(fields.round),
      verdict: fields.verdict,
      base: fields.base,
      head: fields.head,
      reviewer: fields.reviewer,
      patchId: PATCH_ID_RE.test(fields.patch_id ?? "") ? fields.patch_id : undefined,
    };
    if (isTrustedReview(review, viewerLogin)) {
      trusted.push(entry);
    } else {
      ignoredUntrusted.push(entry);
    }
  }
  return { trusted, ignoredUntrusted };
}

function linkReviewFindings(exec, context, pr, reviewId, posted) {
  const path = `repos/${context.repo}/pulls/${pr}`;
  const pages = runGhJson(exec, [
    "api",
    "--paginate",
    "--slurp",
    `${path}/reviews/${reviewId}/comments`,
  ]);
  const comments = Array.isArray(pages[0]) ? pages.flat() : pages;
  const links = new Map();
  for (const comment of comments) {
    const fields = readMarker(comment.body);
    if (fields?.id) links.set(fields.id, comment.html_url);
  }
  runGhJson(
    exec,
    ["api", "--method", "PUT", `${path}/reviews/${reviewId}`, "--input", "-"],
    JSON.stringify({ body: summaryBody(context, posted, links) }),
  );
}

// --- Commands ---

export function post(exec, pr, input, options = {}) {
  const round = validateRound(input);
  const context = getContext(exec);
  const pull = getPull(exec, pr);
  const { reviews, threads } = getReviewsAndThreads(exec, context.repo, pr);
  const { trusted } = partitionSummaryReviews(reviews, context.viewerLogin);

  const head = round.head;
  const previousTrustedHead = trusted.at(-1)?.head;
  const base = round.base ?? previousTrustedHead ?? pull.baseRefOid;
  const reviewerKey = encodeURIComponent(formatAgentLabel(round.reviewer));

  // Duplicate-round guard & partial-failure link recovery
  const existing = trusted.find(
    (entry) =>
      entry.round === round.round &&
      entry.head === head &&
      (!entry.reviewer || entry.reviewer === reviewerKey),
  );
  if (existing) {
    const needsLinking = round.findings.length > 0 && existing.body.includes("](#)");
    if (needsLinking && !options.dryRun && existing.databaseId) {
      const posted = {
        ...round,
        base: existing.base ?? base,
        head,
        patchId: existing.patchId ?? computePatchId(exec, pull.baseRefOid, head),
      };
      linkReviewFindings(exec, context, pr, existing.databaseId, posted);
      return [`Recovered finding links on existing round ${round.round}: ${existing.url}`];
    }
    return [`Round ${round.round} on ${head.slice(0, 7)} already posted: ${existing.url}`];
  }

  let checksNote;
  let checksOverrideReason;

  if (round.findings.length === 0) {
    // 1. Refuse CLEAR on unresolved review threads
    const openThreads = threads.filter((t) => !t.isResolved);
    if (openThreads.length > 0) {
      const list = openThreads.map((t) => `- ${t.url ?? pull.url}${t.isOutdated ? " (outdated)" : ""}`).join("\n");
      throw new Error(
        `Cannot post CLEAR on #${pr}: ${openThreads.length} unresolved review thread(s).\n${list}\nResolve every thread via \`reply\` first. Nothing was posted.`,
      );
    }

    // 2. Refuse CLEAR on merge conflicts
    if (pull.mergeable === "CONFLICTING" || pull.mergeStateStatus === "DIRTY") {
      throw new Error(
        `Cannot post CLEAR on #${pr}: pull request conflicts with ${pull.baseRefName} (mergeable=${pull.mergeable}, state=${pull.mergeStateStatus}). Rebase, resolve conflicts, push, and rerun the review. Nothing was posted.`,
      );
    }

    // 3. Verify head matches PR head before checking CI
    if (head !== pull.headRefOid) {
      throw new Error(
        `Cannot post CLEAR on #${pr}: round head ${head.slice(0, 7)} does not match PR head ${pull.headRefOid.slice(0, 7)}. Nothing was posted.`,
      );
    }

    // 4. Refuse CLEAR on failed checks (unless explicitly overridden with a reason)
    const checkState = inspectChecks(exec, pr);
    if (!checkState.ok) {
      throw new Error(
        `Cannot post CLEAR on #${pr}: failed to read CI checks (${checkState.error}). Nothing was posted.`,
      );
    }
    if (checkState.failed.length > 0) {
      if (!options.allowFailedChecks) {
        const names = checkState.failed.map((c) => c.name).join(", ");
        throw new Error(
          `Cannot post CLEAR on #${pr}: failing CI check(s): ${names}. Fix and push a new commit, or pass --allow-failed-checks "<reason>" for an unrelated flake. Nothing was posted.`,
        );
      }
      checksOverrideReason = options.allowFailedChecks;
    }
    checksNote = summarizeChecksNote(checkState);
  } else {
    const prFiles = getPrFiles(exec, context.repo, pr);
    const skipped = validateFindingsAgainstFiles(round.findings, prFiles);
    if (skipped.length > 0) {
      checksNote = `diff pre-validation skipped for large/binary file(s): ${skipped.join(", ")}`;
    }
  }

  const patchId = computePatchId(exec, pull.baseRefOid, head);
  const posted = {
    ...round,
    base,
    head,
    patchId,
    ...(checksNote ? { checksNote } : {}),
    ...(checksOverrideReason ? { checksOverrideReason } : {}),
  };

  const payload = {
    commit_id: posted.head,
    event: "COMMENT",
    body: summaryBody(context, posted, new Map()),
    comments: posted.findings.map((entry) => ({
      path: entry.path,
      line: entry.line,
      side: entry.side,
      ...(entry.startLine
        ? { start_line: entry.startLine, start_side: entry.side }
        : {}),
      body: findingBody(posted, entry),
    })),
  };

  if (options.dryRun) {
    return [JSON.stringify(payload, null, 2)];
  }

  const path = `repos/${context.repo}/pulls/${pr}`;
  const review = runGhJson(
    exec,
    ["api", "--method", "POST", `${path}/reviews`, "--input", "-"],
    JSON.stringify(payload),
  );
  if (posted.findings.length > 0) {
    linkReviewFindings(exec, context, pr, review.id, posted);
  }
  return [review.html_url];
}

function setThreadResolved(exec, threadId, resolved) {
  const mutation = resolved ? "resolveReviewThread" : "unresolveReviewThread";
  runGhJson(exec, [
    "api",
    "graphql",
    "-f",
    `query=mutation($id:ID!){${mutation}(input:{threadId:$id}){thread{id}}}`,
    "-F",
    `id=${threadId}`,
  ]);
}

export function reply(exec, pr, input, options = {}) {
  const parsed = validateReplies(input);
  const context = getContext(exec);
  const { threads } = getReviewsAndThreads(exec, context.repo, pr);
  const comments = getPrComments(exec, context.repo, pr);

  const trustedComments = comments.filter((comment) =>
    isTrustedComment(comment, context.viewerLogin),
  );

  const targets = parsed.replies.map((entry) => {
    const root = trustedComments
      .filter((comment) => {
        const fields = readMarker(comment.body);
        return fields?.kind === "finding" && fields.id === entry.finding;
      })
      .at(-1);
    const thread = threads.find((t) => t.firstCommentId === root?.id);
    if (!root || !thread) {
      throw new Error(`No review thread found for finding "${entry.finding}" on #${pr}.`);
    }
    return {
      entry,
      root,
      thread,
      body: replyBody(context, parsed.author, entry),
      shouldResolve: entry.status !== "reopened",
    };
  });

  if (options.dryRun) {
    return [
      JSON.stringify(
        targets.map(({ entry, root, thread, body, shouldResolve }) => ({
          finding: entry.finding,
          inReplyToCommentId: root.id,
          threadId: thread.id,
          action: shouldResolve ? "resolve" : "unresolve",
          body,
        })),
        null,
        2,
      ),
    ];
  }

  const path = `repos/${context.repo}/pulls/${pr}`;
  return targets.map(({ root, thread, body, shouldResolve }) => {
    const answer = runGhJson(
      exec,
      ["api", "--method", "POST", `${path}/comments/${root.id}/replies`, "--input", "-"],
      JSON.stringify({ body }),
    );
    if (thread.isResolved !== shouldResolve) {
      setThreadResolved(exec, thread.id, shouldResolve);
    }
    return answer.html_url;
  });
}

export function status(exec, pr) {
  const context = getContext(exec);
  const pull = getPull(exec, pr);
  const { reviews, threads } = getReviewsAndThreads(exec, context.repo, pr);
  const { trusted, ignoredUntrusted } = partitionSummaryReviews(
    reviews,
    context.viewerLogin,
  );
  const openThreads = threads.filter((t) => !t.isResolved);
  const latest = trusted.reduce(
    (best, cur) => (!best || cur.round >= best.round ? cur : best),
    undefined,
  );
  const currentPatchId = computePatchId(exec, pull.baseRefOid, pull.headRefOid);

  let state = "missing";
  let detail = "No trusted review round posted yet.";
  if (latest) {
    if (pull.headRefOid.startsWith(latest.head)) {
      if (latest.verdict === "clear" && openThreads.length === 0) {
        state = "clear";
        detail = `Round ${latest.round} is CLEAR on current head ${pull.headRefOid.slice(0, 7)}.`;
      } else if (latest.verdict === "clear") {
        state = "open_threads";
        detail = `Round ${latest.round} posted CLEAR, but ${openThreads.length} review thread(s) are open.`;
      } else {
        state = "blocking";
        detail = `Round ${latest.round} has blocking findings on ${latest.head.slice(0, 7)}.`;
      }
    } else if (
      latest.verdict === "clear" &&
      openThreads.length === 0 &&
      latest.patchId &&
      currentPatchId &&
      latest.patchId === currentPatchId
    ) {
      state = "clear_rebased";
      detail = `Round ${latest.round} CLEAR carried over via matching patch_id (same patch, different base — CI must still pass on ${pull.headRefOid.slice(0, 7)}).`;
    } else {
      state = "stale";
      detail = `Round ${latest.round} reviewed ${latest.head.slice(0, 7)}, but PR head is now ${pull.headRefOid.slice(0, 7)} (re-review needed).`;
    }
  }

  return {
    pr: Number(pr),
    repo: context.repo,
    head: pull.headRefOid,
    state,
    detail,
    latestTrustedRound: latest
      ? {
          round: latest.round,
          verdict: latest.verdict,
          head: latest.head,
          author: latest.author,
          url: latest.url,
          ...(latest.patchId ? { patchId: latest.patchId } : {}),
        }
      : null,
    openThreads: openThreads.map((t) => ({
      id: t.id,
      url: t.url,
      outdated: t.isOutdated,
    })),
    ignoredUntrustedMarkers: ignoredUntrusted.map((entry) => ({
      round: entry.round,
      verdict: entry.verdict,
      author: entry.author,
      authorAssociation: entry.authorAssociation,
      url: entry.url,
    })),
  };
}

export function schemaText() {
  return JSON.stringify(
    {
      severities: Object.fromEntries(
        Object.entries(SEVERITIES).map(([k, v]) => [k, v.tip]),
      ),
      statuses: Object.fromEntries(
        Object.entries(STATUSES).map(([k, v]) => [k, v.tip]),
      ),
      round: {
        round: 1,
        head: "<full 40-char commit SHA that was reviewed>",
        base: "<optional base commit SHA>",
        reviewer: {
          model: "<model name>",
          effort: "high",
          harness: "<optional harness>",
        },
        findings: [
          {
            id: "kebab-case-slug",
            severity: "critical | high | medium",
            axis: "standards | spec",
            side: "RIGHT | LEFT (default RIGHT)",
            path: "path/to/file.ts",
            line: 10,
            startLine: 8,
            title: "One-sentence consequence.",
            body: "Mechanism and concrete failing case in 2-3 sentences.",
            fix: "Smallest root-cause change (or provide suggestion: string[]).",
            proof: {
              command: "exact command run",
              output: "observed output",
              expected: "expected output or quoted authority",
            },
          },
        ],
      },
      replies: {
        author: {
          model: "<optional model name>",
          effort: "high",
          harness: "<optional harness>",
        },
        replies: [
          {
            status: "fixed",
            finding: "kebab-case-slug",
            commit: "<sha>",
            text: "What changed.",
            proof: { command: "rerun command", output: "passing output" },
          },
          {
            status: "followup",
            finding: "kebab-case-slug",
            issue: 123,
            text: "Why deferred.",
          },
          {
            status: "declined",
            finding: "kebab-case-slug",
            text: "Disproving evidence.",
            proof: { command: "optional command", output: "optional output" },
          },
          {
            status: "reopened",
            finding: "kebab-case-slug",
            text: "What remains broken.",
          },
        ],
      },
    },
    null,
    2,
  );
}

export function parseCliArgs(argv) {
  const positionals = [];
  const options = { dryRun: false, allowFailedChecks: undefined };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--allow-failed-checks") {
      const reason = argv[i + 1];
      if (!reason || reason.startsWith("--")) {
        throw new Error('--allow-failed-checks requires a non-empty "<reason>" argument.');
      }
      options.allowFailedChecks = reason.trim();
      i += 1;
    } else if (arg.startsWith("--")) {
      throw new Error(`Unknown flag: ${arg}\n\n${USAGE}`);
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, options };
}

export function main(argv, exec = defaultExec) {
  const { positionals, options } = parseCliArgs(argv);
  const [command, pr, file] = positionals;
  if (command === "schema") return [schemaText()];
  if (command === "status") {
    if (!pr || !/^\d+$/.test(pr)) throw new Error(USAGE);
    return [JSON.stringify(status(exec, pr), null, 2)];
  }
  if ((command === "post" || command === "reply") && pr && /^\d+$/.test(pr) && file) {
    const input = JSON.parse(readFileSync(file, "utf8"));
    return command === "post"
      ? post(exec, pr, input, options)
      : reply(exec, pr, input, options);
  }
  throw new Error(USAGE);
}

if (process.argv[1]) {
  let entryHref;
  try {
    entryHref = pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    entryHref = pathToFileURL(process.argv[1]).href;
  }
  if (import.meta.url === entryHref) {
    try {
      for (const line of main(process.argv.slice(2))) console.log(line);
    } catch (error) {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    }
  }
}
