# Agent-facing prose craft

Load this reference when drafting or editing `SKILL.md`, `AGENTS.md`, templates, or disclosed reference docs.

## Core levers

- **Context pointers decide reliability.** A pointer states what the target is and the exact branch condition for loading it. If an agent forgets a required reference, sharpen the pointer wording before inlining the content.
- **Checkable, demanding completion criteria.** Replace vague bounds ("understand the code") with observable gates ("list every modified caller and its verification command"). Demand drives thoroughness without micromanaging every sub-step.
- **Leading words over restated paragraphs.** Reuse a compact, pretrained concept (*red/green*, *two-way door*, *blast radius*, *blocking finding*) consistently across pointers and steps to anchor behavior in minimal tokens. Avoid invented jargon that requires re-explaining.
- **Prompt the positive.** Stating a prohibition activates the forbidden concept. State the target behavior directly ("write one-line summaries"); keep prohibitions only for hard guardrails and always pair them with the positive rule.
- **Co-locate by concept, disclose by branch.** Keep a concept's rule, exception, and reason under one heading. Push content needed by only some branches into `references/` so top-level steps stay scannable.

## Sentence and structure rules

Write in US English so any reader or literal-minded agent acts correctly on the first read:

- **One idea per sentence:** aim for <= 20 words in procedures and <= 25 in explanations. Avoid semicolons and nested parentheticals.
- **Active voice and imperative steps:** name the actor in explanations; put the condition before the action in procedures ("If a check fails, read its log before rerunning").
- **Consistent terminology:** one term, one meaning. Repeat the exact noun instead of ambiguous pronouns ("it", "this"). Prefer exact backticked commands, flags, and paths.
- **Use `must`, `can`, and `do not`:** avoid `should` when the rule is mandatory.
- **Lead with the rule or command:** follow with a one-clause reason so the reader handles unforeseen edge cases.
- **Match format to content:** fenced blocks for commands, lists for enumerable checks, compact tables for mappings, short paragraphs (<= 5 sentences).

## Pruning checklist

Delete any line that fails these tests:

- **No-op test:** does removing this sentence change what a strong model does by default? If not, delete the entire sentence.
- **Single source of truth:** is the same rule stated in two places? Keep one authoritative home and point to it.
- **Environment cache test:** can the agent discover this with one cheap lookup (`package.json`, `--help`, directory listing)? Leave live lookups to the environment; document only unwritten conventions, rationale, and traps.
- **Consumer-world test:** remove changelogs ("now also…", "no longer…"), process residue ("per review", "as discussed"), filler ("basically", "simply", "note that"), meta-text ("This section covers…"), and pointers the reader cannot resolve.
