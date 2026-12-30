---
name: ship-pr
description: Prepare, open, update, or ready a pull request with before/after behavior evidence, merge-danger analysis, development friction notes, and an autonomous independent review loop. Stops at merge-ready and never merges without explicit authorization.
---

# Ship a pull request

Make every pull request reviewable from its behavior, evidence, and engineering context, then drive it through independent review until merge-ready. **Never merge a pull request unless the user explicitly authorizes merging that PR.**

Read [`references/evidence.md`](references/evidence.md) for capture craft, slow-motion motion clips, and `gh --attach` uploads. Read [`references/template.md`](references/template.md) when the target repository has no PR template or omits required sections.

## 1. Discover repo conventions and overlap

Before writing or pushing:

- Check open pull requests (`gh pr list --state open`) for overlapping files or seams.
- Inspect the repository's `.github/pull_request_template.md`, `CONTRIBUTING.md`, `AGENTS.md`, package scripts, and CI workflows. Honor existing PR template headings and add only the missing evidence, merge-danger, or friction sections.
- Run the repository's relevant lint, typecheck, and tests before opening. Report any check that was not run and why.

## 2. Capture and verify behavior evidence

- Prove every behavioral claim with concrete output or captures tied to a commit SHA (`At <sha>`).
- For modified UI or user-visible behavior, capture a runnable **before** state (from the PR base branch) alongside **after** under matching viewport, device, locale, theme, and seeded state. New screens need no before capture.
- Store captures and friction notes outside the working tree (`/tmp/pr-evidence/<slug>/`) or in a gitignored path. Never commit temporary evidence unless requested as a test fixture.
- Account for every affected surface honestly: responsive web does not prove native mobile, bundle compilation does not prove a running app, simulators do not prove physical devices, and mocks do not prove live auth or external APIs.
- Use synthetic data only. Label every verification check `passed`, `failed`, `blocked`, or `not tested`, and keep failure evidence when something is blocked.
- Inspect every screenshot and recording frame before uploading: confirm modified areas are visible (not cut off below the fold), free of clipping, overlap, safe-area, or keyboard defects, and sanitized (no tokens, secrets, private emails, or customer data).

## 3. Write the PR body and open as draft

Structure the PR simplest-first (see [`references/template.md`](references/template.md)):

1. **In short:** up to five plain sentences stating what changes for a person or operator. Avoid internal identifiers and link the issue (`Closes #<n>` or `Part of #<n>`).
2. **Changes:** lead with the smallest table, diagram, or before/after visual that explains the delta in five seconds, followed by at most a few bullets on non-obvious *why* decisions. Never restate the file diff.
3. **Merge danger:** state **Two-way door** (cleanly reversible by revert) or **One-way door** (migrations, persisted schemas/identifiers, wire contracts, auth boundaries, or outbound side effects that revert does not undo) plus concrete **Blast radius**. Omit only on docs-only PRs.
4. **Review focus:** rejected trade-offs, subtle boundaries, or open questions only. Omit if none.
5. **Testing:** one item per claim with the exact command or steps, status, and proving capture right beside it. For non-visual edits to UI files, state `No visual change: <reason>`.
6. **Models (optional):** include only when the repository's template or the user requests AI attribution; use only harness- or brief-reported values and never guess.
7. **Development friction (collapsed):** keep the whole block collapsed under `<details><summary>Development friction</summary>...</details>` so reviewers stay focused on the change while later cross-PR analysis has full context. Jot notes live during work in an ignored file (a long session or compaction forgets them), then move them into the PR before review. Do no research to fill it; answer from your own work:
   - What did you do twice or throw away, and why?
   - Which wrong path did you take, and what misled you?
   - What information was missing, wrong, contradictory, or hard to find?
   - Which instruction, check, or tool forced a useless step?
   - What did you wait for, or what review finding could have been caught earlier?
   - What did you discover that the next agent will have to discover again?

   Write one account per problem, worst first, with no filler: what happened, where, and the evident cause (skip review round counts and suggested fixes). Keep the two lists (**Repository and workflow**, and **Local setup** for what another machine would not meet), and write `None.` in a list with none:

   > - **A new lint rule failed CI after passing locally.** I ran only the rule's own unit test, and CI failed on the manifest check because every rule must also be registered in the check index. Cause: the one test file I ran did not cover registration.

Open as a draft with `gh pr create --draft --body-file <file>` (adding `--attach` for media per [`references/evidence.md`](references/evidence.md)). Reload the PR and confirm every attachment renders cleanly. Where the active harness supports task or thread titles, prefix the title with `#<PR number>` after opening.

## 4. Autonomous review-to-ready loop

Opening a draft PR authorizes and requires running the independent review cycle immediately; do not pause after opening to wait for permission to review. Hold as **draft** with a `do not merge` note only when an open owner decision blocks progress or the user explicitly asked for a draft.

1. **Run independent review:** invoke `review-pr` in a fresh, isolated reviewer context (never self-review as `CLEAR`). If `review-pr` is not installed, launch a fresh read-only reviewer covering spec and standards with proof-gated blocking findings and zero edits. If the active harness cannot spawn an independent reviewer, keep the PR in **draft** and state explicitly that independent review did not run.
2. **Fix and re-verify:** address every blocking finding, rerun each finding's proof, reply and resolve every thread, and run fresh review rounds until `CLEAR`.
3. **Refresh stale captures:** before marking ready, run `git diff --stat <capture-sha> HEAD -- <screen-files>` for every visual capture and recapture any artifact whose screen changed.
4. **Wait for CI and promote:** wait for configured repository checks on the `CLEAR` head to pass, then mark the PR ready (`gh pr ready <pr>`).

## 5. Merge authority and child reporting

- **Default (`return-ready`):** hand back the merge-ready PR without merging.
- **Explicit merge authority (`merge-when-green`):** merge only when the user explicitly granted merge permission for this exact PR scope. Revoke back to `return-ready` automatically if scope expands materially (new public surface, schema/migration, security boundary, dependency, or architectural shift).
- **Child agent reporting:** when running as a delegated subagent, report back only on terminal states (merge-ready, merged, failed) or actionable blockers. Never send periodic waiting heartbeats.
