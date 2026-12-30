# Engineering Skills

Portable, repo-agnostic agent skills for high-rigor engineering workflows: adversarial multi-agent design councils, evidence-backed pull requests, proof-gated reviews, and skill authoring.

Every skill stands on its own. Install the full pack or pick one skill; none of them depend on a custom `AGENTS.md`, a specific framework, or a monorepo toolchain.

## Skills

### User-invoked

| Skill | What it does | Example prompt |
| --- | --- | --- |
| [`council`](skills/council/SKILL.md) | Runs an unbounded adversarial multi-agent design council (blind round, flat-ledger cross-examination, unanimous convergence) before writing code. | `/council Should we move job scheduling to a dedicated worker queue or keep it in Postgres?` |

### Model-invoked

| Skill | What it does | Example prompt |
| --- | --- | --- |
| [`review-pr`](skills/review-pr/SKILL.md) | Performs a single-read, two-pass (spec + standards) adversarial review with proof-gated blocking findings, structured GitHub review rounds/replies, and a simplification pass. | `Review PR #42 and post any proof-gated findings.` |
| [`ship-pr`](skills/ship-pr/SKILL.md) | Captures before/after behavior evidence, writes a reviewer-first PR with merge danger and friction notes, runs independent review until `CLEAR`, and marks the PR ready (never merges without explicit authority). | `Open a PR for this branch with before/after evidence and get it merge-ready.` |
| [`write-for-consumer`](skills/write-for-consumer/SKILL.md) | Keeps UI copy, error/empty states, docs, and model prompts strictly in the reader's world, free of internal machinery, code identifiers, file paths, issue numbers, changelogs, and process residue. | `Audit the new screen's copy and error messages from the user's perspective.` |
| [`write-skill`](skills/write-skill/SKILL.md) | Authors, refactors, packages, and tests standalone agent skills with sharp triggers, progressive disclosure, and portability checks. | `Write a skill for our database migration checklist.` |

## Installation

Choose **one** install method per harness. Installing both a plugin and `skills.sh` in the same harness loads every skill twice.

> **Private repository note:** While this repository is private, install commands require authenticated GitHub access (`gh auth login` or configured SSH/HTTPS credentials with collaborator access).

<details>
<summary><strong>Claude Code (plugin)</strong></summary>

```sh
claude plugin marketplace add filipemsilv4/skills
claude plugin install filipe-skills@filipemsilv4
```

</details>

<details>
<summary><strong>Codex (plugin)</strong></summary>

```sh
codex plugin marketplace add filipemsilv4/skills
codex plugin add filipe-skills@filipemsilv4
```

</details>

<details>
<summary><strong>GitHub Copilot (CLI / VS Code)</strong></summary>

```sh
copilot plugin marketplace add filipemsilv4/skills
copilot plugin install filipe-skills@filipemsilv4
```

</details>

<details>
<summary><strong>Universal editable copy (<code>skills.sh</code>)</strong></summary>

Install all skills:

```sh
npx skills@latest add filipemsilv4/skills
```

Install a single skill:

```sh
npx skills@latest add filipemsilv4/skills --skill council
```

</details>

<details>
<summary><strong>Gemini CLI</strong></summary>

```sh
gemini skills install https://github.com/filipemsilv4/skills.git --path skills
```

</details>

## Requirements

- `git` and GitHub CLI (`gh` 2.80+ recommended; `--attach` for PR media uploads requires recent `gh`).
- Node.js 20+ for bundled zero-dependency helper scripts.
- A harness that supports isolated subagents for multi-agent `council` and independent PR reviews (when unavailable, skills explain how to run isolated sessions manually instead of simulating independence in one context).

## Notes

- **No silent self-merging:** `ship-pr` stops at merge-ready (`return-ready`) unless you explicitly grant merge authority for that PR.
- **`CLEAR` is a review record, not branch protection:** repositories that want GitHub to block merges without a `CLEAR` round should pair it with their own CI status check.

## Credits

Design ideas in these skills draw inspiration from community engineering workflows, including Matt Pocock's agent-writing principles (`mattpocock/skills`), HumanLayer's PR blast-radius framing, and Simplified Technical English. All prose and scripts in this repository are original works released under the [MIT License](LICENSE).
