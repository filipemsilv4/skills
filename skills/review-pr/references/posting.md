# Publishing review rounds and replies

Load this reference when posting a review round, answering findings, or checking `CLEAR` status on GitHub (or formatting a Markdown review outside GitHub).

## Using the bundled helper script (GitHub + Node 20+)

Resolve `scripts/review-posts.mjs` relative to this skill's installed directory (for example `<skill-dir>/scripts/review-posts.mjs`, or `${CLAUDE_PLUGIN_ROOT}/skills/review-pr/scripts/review-posts.mjs` in Claude Code plugins) and run it from the **target repository's working directory**. It uses Node 20+ built-ins, `git`, and authenticated `gh` with zero npm dependencies.

```sh
node <skill-dir>/scripts/review-posts.mjs schema
node <skill-dir>/scripts/review-posts.mjs post <pr> <round.json> [--dry-run] [--allow-failed-checks "<reason>"]
node <skill-dir>/scripts/review-posts.mjs reply <pr> <replies.json> [--dry-run]
node <skill-dir>/scripts/review-posts.mjs status <pr>
```

## Rules and behavior

- **Always post as the agent that wrote it:** the reviewer subagent posts its own round; the implementer posts `reply`. Always submit as a `COMMENT` review (so self-authored PRs never hit GitHub's self-approval/request-changes rejection); the verdict lives in the summary body and marker.
- **Clean rounds still post:** `"findings": []` posts `ROUND N · CLEAR` with commit range and canonical `patch_id` (when local commits exist).
- **`CLEAR` gates:** `post` refuses `CLEAR` when any review thread is unresolved (including outdated threads), when the PR has merge conflicts, or when `gh pr checks` reports a failed check (`bucket === "fail"`). Pending, cancelled, skipped, or absent checks do not block `CLEAR` and are noted in the summary. To bypass an unrelated check flake, pass `--allow-failed-checks "<reason>"` (the reason prints in the summary).
- **Diff anchoring and deleted lines:** every finding is pre-validated against the PR diff hunks when GitHub returns a file `patch`. Use `side: "LEFT"` for findings on deleted lines (default `"RIGHT"`). If a defect lives outside changed lines, anchor to the nearest related changed line and state the exact file and line in `body`.
- **Trusted-author markers:** `status` and duplicate/previous-head lookups accept `<!-- agent-review ... -->` markers only from the authenticated user or authors with `OWNER`, `MEMBER`, or `COLLABORATOR` association, reporting ignored untrusted markers separately.
- **Retry safety:** re-running `post` for the same `(round, head, reviewer)` never posts a duplicate review; if an earlier run failed before linking findings in the summary, it finishes linking the existing review instead.
- **Wording craft:** `title` states the consequence in one sentence (not the mechanism); `body` explains mechanism and concrete failing case in 2–3 sentences; `suggestion` supplies exact replacement lines for `startLine`–`line` (use `fix` when non-local).
- **Never edit posted markers by hand:** update via `post` or `reply`. For screen-visible `fixed` replies, embed updated before/after captures in the PR body and link to them in the reply `text`.

### Severities

- `critical`: data loss, security exposure, or broken release. Blocks merge.
- `high`: wrong behavior on a reachable path. Blocks merge.
- `medium`: edge-case defect or standards gap with real cost. Blocks merge until fixed here or deferred to a tracked follow-up issue.

### Reply statuses

- `fixed`: fixed in `commit` with rerun `proof`. Auto-resolves the thread.
- `followup`: out of scope and tracked in `issue`. Auto-resolves the thread.
- `declined`: kept as is with disproving evidence in `text` (and optional `proof`). Auto-resolves the thread.
- `reopened`: reviewer-only; fix is incomplete. Reopens the thread.

## Fallback without Node, `gh`, or GitHub

When `scripts/review-posts.mjs` cannot run (GitLab, Bitbucket, local branch review, or no Node/`gh`), output a single structured Markdown review keeping the exact same proof bar:

```markdown
## Review Round <N> — <CLEAR | X BLOCKING>

> Written by an AI agent (<model>, <effort>). Scope: `<base>..<head>`.

### [<SEVERITY> · <axis>] <path>:<line> — <One-sentence consequence>

<Mechanism and concrete failing case in 2–3 sentences.>

**Proof**
- Command: `<exact command>`
- Observed: `<trimmed output>`
- Expected: `<expected behavior or quoted authority>`

**Fix:** <smallest root-cause change>
```
