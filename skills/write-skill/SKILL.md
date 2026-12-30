---
name: write-skill
description: Create, refactor, split, package, or audit standalone agent skills and agent-facing docs (`SKILL.md`, `AGENTS.md`, `CLAUDE.md`). Use when writing a new skill, sharpening weak triggers, trimming bloated instructions, or making repo-specific workflows portable.
---

# Write a skill

Build agent documents that produce the same disciplined process across runs and repositories, with minimum context load and zero hidden coupling.

Read [`references/mechanics.md`](references/mechanics.md) when choosing invocation mode, frontmatter fields, splitting boundaries, or multi-harness packaging. Read [`references/prose.md`](references/prose.md) when drafting or tightening the instructions themselves.

## Authoring sequence

Complete each step against its checkable exit criterion before moving on.

1. **Collect real cases.** Gather at least two concrete prompts that must trigger the skill and one realistic near-miss prompt that must *not* trigger it.
   *Done when:* every intended branch of the workflow is represented by a real prompt, plus one negative trigger case.
2. **Choose invocation mode.** Decide whether the agent or another skill must reach this skill autonomously (model-invoked) or whether only the human types its name (user-invoked: `disable-model-invocation: true` in `SKILL.md` and `policy.allow_implicit_invocation: false` in `agents/openai.yaml`). See [`references/mechanics.md`](references/mechanics.md#invocation-mode).
   *Done when:* invocation mode is chosen and justified by who needs to reach the skill.
3. **Write the description as a context pointer.** Front-load the leading action words and name one trigger per genuinely distinct branch. Strip trigger lists to a concise human summary when user-invoked.
   *Done when:* every branch has exactly one trigger, synonyms are collapsed, and the YAML frontmatter parses under strict YAML rules (quote values containing `: ` or starting with YAML indicators).
4. **Place every rule on the information hierarchy.** Keep the main `SKILL.md` focused (~60–150 lines):
   - **In-file steps:** the ordered actions every run performs, each ending on a checkable completion criterion.
   - **In-file reference:** universal invariants needed on every branch, co-located by concept.
   - **Disclosed reference (`references/`, `scripts/`):** branch-only rules, templates, and deterministic scripts behind sharp pointers.
   *Done when:* nothing needed by only one branch bloats `SKILL.md`, and every pointer states when to load its target.
5. **Prune and sharpen prose.** Apply [`references/prose.md`](references/prose.md): replace restatements with leading words, rephrase prohibitions as positive targets where possible, keep one source of truth, leave live one-command lookups to the environment, and delete no-ops that only restate default model behavior.
   *Done when:* every remaining sentence changes agent behavior relative to the default and no fact is duplicated across files.
6. **Verify portability and isolation.** Confirm the skill stands alone when installed without sibling skills or a custom `AGENTS.md`:
   - Zero relative links escaping the skill directory (`../other-skill/` breaks single-skill installs). Reference sibling skills by name with a one-line inline fallback.
   - Zero hardcoded repo names, private paths, custom CI workflow names, or internal package scripts unless bundled inside the skill's own `scripts/` folder.
   - Bundled runtime scripts use standard-library built-ins only (zero external package imports).
   *Done when:* a cold reader in an unrelated repository can execute every instruction without unresolved pointers.
7. **Test in a fresh context.** Run the skill on one positive prompt and one negative near-miss prompt in a clean context (or compare behavior with and without the skill). Check that YAML frontmatter, `agents/openai.yaml` parity, and internal links pass validation.
   *Done when:* the positive case follows the required process without prompting for missing context, the negative case does not misfire, and all packaging checks pass.
