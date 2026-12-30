---
name: write-for-consumer
description: Write or audit UI copy, error and empty states, user-facing messages, docs, or model prompts from the consumer's world. Use whenever changing text a person or model reads so no internal machinery, code identifiers, file paths, issue numbers, changelogs, or process residue leak into the text.
---

# Write for the consumer

Reread every user-facing or model-facing text from the **consumer's world** before shipping: can the reader resolve every reference, act without knowing hidden machinery, and understand it cleanly without assuming a diff?

## Never leak into consumer text

Strip these five classes from UI copy, notifications, help text, public docs, and model-facing prompts:

- **Unresolvable pointers and developer references:** issue numbers (`#123`), PR numbers, repository paths (`src/...`, `packages/...`, `apps/...`), source filenames (`*.ts`, `*.tsx`, `*.py`), or links the reader cannot open.
- **Author vocabulary:** database table names, internal function/component/module names, feature flags, or raw enum keys outside an explicit API or schema reference.
- **Invisible machinery:** background queues, sync workers, caches, retry loops, migrations, or internal state machines the person never interacts with directly.
- **Embedded changelogs:** "now also…", "no longer…", "was changed to…", "previously…". State how things work today in present tense.
- **Process residue:** "per review", "as discussed", "fixed in round 2", or agent/session names.

Put issue numbers, file paths, changelogs, and implementation rationale in **issues, commit messages, and pull requests**, never inside text read by a user or model.

## Interface and UI copy

The default is **no text**. Add words only when the person cannot act without them.

- Do not write an explanatory sentence under a page title. Do not greet, reassure, narrate how the interface works, or add footnotes.
- Keep a list row's secondary line to **live data only**: a date, a count, or a state.
- Make every button a concrete verb.
- Keep an empty state to one short line and at most one primary action.
- Make an error state name what failed and offer the next action. Never dump stack traces, internal error codes, or backend component names.
- Explain privacy, permissions, or side effects only at the exact moment the person makes a decision about them.
- Before asking for review, look at the rendered screen and delete every word the interface works without.

## Model-facing prompts and tool descriptions

Apply the same consumer boundary when writing instructions or tool descriptions read by an LLM:

- Describe only what the model observes and can act on.
- Never reference internal handlers, storage tables, feature flags, file paths, issue numbers, or past changes the model cannot inspect.

## Before finishing

Scan every added or edited string with zero repository context:

1. Can the intended reader understand every noun without reading the codebase?
2. Does any string mention an issue number, file path, source filename, internal identifier, changelog word, or review note?
3. For UI copy, can any sentence, subtitle, or helper line be deleted without hurting the person's ability to act?
