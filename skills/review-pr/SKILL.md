---
name: review-pr
description: Review a pull request or branch in two passes (spec and engineering standards) with proof-gated blocking findings, post structured GitHub review rounds and replies, or run a deletion and test-pruning pass. Use when reviewing a PR, briefing an independent reviewer subagent, answering review findings, or simplifying existing code and tests.
---

# Review a pull request

One fresh independent reviewer executes both passes (**spec** and **standards**) in a single read of the change.

**A finding exists only when a run proves it.** Reading shows where to look; a command proves the defect. Every posted finding blocks merge, so drop any remark no run proves.

Read [`references/posting.md`](references/posting.md) when publishing review rounds, answering findings, or checking `CLEAR` status on GitHub (or when posting Markdown outside GitHub). Read [`references/simplification.md`](references/simplification.md) for periodic code-deletion and test-pruning passes.

## 1. Prepare

1. Read the PR description, linked issue or spec, repository docs (`AGENTS.md`, `CONTRIBUTING.md`, style or architecture guides), and earlier review rounds with replies. Never re-raise a settled finding unless its code changed again.
2. Read the full branch diff (`git diff $(git merge-base <base> HEAD)...HEAD`) and surrounding code where new code meets existing code.
3. Discover the repository's real test, lint, typecheck, and build commands from CI config and package manifests.

## 2. Spec pass

- **Evidence & visual inspection:** verify captures match the current head (`git diff --stat <capture-sha> HEAD -- <screen-files>`) and cover every touched UI surface. Inspect attached media directly. Flag changes cut off below the fold, clipping, overlap, safe-area or keyboard defects, mismatched before/after states, or motion PRs missing a slow-motion clip.
- **Acceptance criteria:** verify every observable requirement in the linked issue or spec (proof: failing test, local integration run, or app capture).
- **Spec fidelity & consumer copy:** flag contradictions with primary requirements, invented scope restrictions not justified by the spec, or user-facing/UI/model text leaking internal machinery, code identifiers, file paths, issue numbers, changelogs, or process residue (apply `write-for-consumer` if installed).

## 3. Standards pass

Repository-documented standards take precedence. Apply these universal engineering checks and prefer deleting complexity over moving it around:

- **One owner & automated enforcement:** flag duplicated logic or structural rules added without an automated check (type, lint, or static test); include the copy count in the finding.
- **Boundaries & invariants:** flag runaway file growth (~1,000+ LOC non-generated files), ad-hoc conditionals injected into unrelated flows, unchecked casts (`any`), unnecessary optionals, or silent fallbacks hiding broken invariants.
- **Authorization & confidentiality:** verify server-side caller identity (never trust client-supplied identity arguments), per-document and parent-container ownership on reads and writes, zero PII leaks by client-supplied ID, and zero plaintext secret persistence.
- **Concurrency & durability:** flag half-applied updates, non-idempotent retries, race conditions, or independent I/O serialized needlessly.
- **Necessity:** flag options no caller sets, unreachable branches, single-caller renaming wrappers, speculative compatibility layers, or duplicates of existing helpers.
- **Tests & negative controls:** flag removed or weakened assertions, change-detector tests, mock-heavy UI mirrors that cannot catch layout or runtime bugs, or any new guard/validator/refusal lacking a failing test on invalid input.
- **Scale, cost & root cause:** flag unbounded queries (`O(all history)` or N+1 loops), write/index/fan-out amplification, bundle or memory regressions, additive band-aids over a weaker primitive, or patching one caller while leaving the bug copyable.
- **Cheating on suppressions and boundaries:** flag vacuous lint/typecheck disable reasons, ordinary comments disguised as structural annotations, or unrelated side effects stuffed into primitive modules (proof: quoted diff line vs documented rule).

## 4. Findings, proof, and anti-sycophancy

Every finding must include: `path`, `line` (and `side: "LEFT"` for deleted lines), one-sentence consequence, `proof` (`command`, `output`, `expected`), and the smallest root-cause `fix` or inline `suggestion`.

- **What counts as proof:** a failing behavioral test or scratch repro script, integration output, visual capture, or command output proving a standards/scale breach (`git grep` showing duplicates or zero callers, mutation leaving tests green, `wc -l`, or measured latency/I/O/size growth).
- **Symmetry (anti-sycophancy):** requesting to add or keep code or a test requires proving the concrete failure mode at the right boundary; requesting to delete requires proving low signal or remaining coverage.
- **Drop unproven remarks:** leave out style preferences, wording nitpicks, alternative refactors without measured gain, and hypothetical risks. File base-existing bugs not copied or newly reached as separate issues. You may add to your final report, from memory, friction you felt during your own review.

## 5. Rounds and answering findings

- **Round 1:** review the full diff across both passes. A clean Round 1 still posts `CLEAR` and needs no rerun. Clean rebases preserving canonical `patch_id` carry over the review (CI must still pass on the new head).
- **Later rounds:** rerun each fixed finding's proof on the new head, inspect fix commits for regressions, and flag bloat added for earlier findings; skip unchanged code.
- **Recurring finding:** if the same defect class returns twice, settle it repo-wide with a type or static check before patching again.
- **Answering findings (implementer):** rerun each finding's proof before replying: `fixed` (with commit SHA + rerun proof, plus PR capture link for visual fixes), `followup` (with issue number), or `declined` (with disproving command or authority). Prefer a smaller or deletive root fix over piling on defensive branches or mocks; decline with proof rather than adding low-signal code to appease a reviewer. Only the reviewer posts `reopened` when a fix is incomplete.

## 6. Briefing an independent reviewer

Use **one** fresh-context read-only reviewer covering both passes (never parallel per-pass or per-file reviewers, and never self-review as `CLEAR`). The reviewer never edits, commits, or merges; keep repro scripts scratch-only. Supply: exact model and effort, working directory, diff command, PR/issue numbers, prior rounds, round number (and fix commits for Round 2+), this skill, and the path to `scripts/review-posts.mjs` inside this skill folder.
