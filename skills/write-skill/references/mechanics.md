# Skill mechanics and packaging

Load this reference when deciding invocation mode, splitting skills, or packaging a skill for multi-harness distribution.

## Invocation mode

Every skill spends one of two budgets:

- **Context load:** permanent tokens and attention paid on every turn by always-loaded descriptions and `AGENTS.md` lines.
- **Cognitive load:** the human burden of remembering which skill exists and when to type it.

Choose between the two modes explicitly:

| Mode | Frontmatter & manifest | When to pick it |
| --- | --- | --- |
| **Model-invoked** | Omit `disable-model-invocation`; write a trigger-oriented `description`. Omit `allow_implicit_invocation: false` in `agents/openai.yaml`. | The agent must load the skill autonomously, or another skill must invoke it. Users can still invoke it manually. |
| **User-invoked** | Set `disable-model-invocation: true` in `SKILL.md` **and** `policy.allow_implicit_invocation: false` in `agents/openai.yaml`. Write a one-line human summary in `description`. | Expensive, high-blast-radius, or strictly intentional workflows that must fire only when the user asks by name. Zero context load; no other skill can invoke it. |

## When to split

Split one skill into two only when the boundary earns the extra load:

- **Split by sequence** when visible post-completion steps consistently tempt the agent to rush an earlier step and sharpening the completion criterion failed. Hiding later steps works only across a real context boundary (a handoff or fresh subagent).
- **Split by invocation** when a sub-workflow has a distinct trigger word users invoke independently or another skill must call it. Never split a helper format into its own skill if installing one half without the other breaks the workflow; keep it in `references/` instead.
- **Router skills:** if user-invoked skills multiply past easy recall, add one user-invoked router skill listing when to type each name. Remember a router can only advise; it cannot invoke user-only skills on the user's behalf.

## Frontmatter and folder layout

```text
skills/<skill-name>/
├── SKILL.md               # required; frontmatter `name` matches `<skill-name>`
├── agents/openai.yaml     # display metadata + implicit-invocation policy parity
├── references/            # disclosed branch-only docs and templates
└── scripts/               # zero-dependency helper scripts invoked relative to SKILL.md
```

- `name`: kebab-case (`^[a-z0-9]+(-[a-z0-9]+)*$`), max 64 chars, identical to the directory name, collision-safe with common community skills.
- `description`: max 1024 chars; quote any value containing `: ` or starting with YAML indicator characters (`[`, `{`, `*`, `&`, `!`, `>`, `|`, `%`, `@`, `` ` ``).
- **Strict isolation:** never link outside `skills/<skill-name>/` with `../`. Single-skill installs (`npx skills add <owner>/<repo> --skill <name>`) copy only that folder.
- **Keep tests outside `skills/`:** place unit tests in repo-root `tests/` so installers never copy tests into consumer projects.
- **No symlinks:** some plugin installers drop or reject symlinks.
- **Plugin manifest hygiene:** keep `version` in `.claude-plugin/plugin.json` (bump on every shipped change so managed installs update), list every skill folder explicitly, and avoid a root `CLAUDE.md` (strict plugin validators reject it).
