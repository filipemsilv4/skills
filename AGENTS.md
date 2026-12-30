# Maintainer guide

This repository distributes standalone, repo-agnostic agent skills. Every directory under `skills/<name>/` must work when installed on its own in any codebase, with zero assumptions about the target repository's stack, CI, or `AGENTS.md`.

## Layout rules

- Keep `skills/` flat (`skills/<name>/SKILL.md`); do not add category folders or symlinks.
- Do not add a root `CLAUDE.md` (Claude Code plugin validation rejects it).
- Every skill must ship `SKILL.md` and `agents/openai.yaml`.
- Keep invocation parity: `disable-model-invocation: true` in `SKILL.md` must match `policy.allow_implicit_invocation: false` in `agents/openai.yaml`.
- Keep every relative link inside its own skill folder. Reference sibling skills by name with an inline fallback so single-skill installs never break.
- Shipped runtime scripts under `skills/` must use Node 20+ built-ins only (zero external npm imports).
- Put unit tests under repo-root `tests/` so installers never copy tests into target repositories.
- `.claude-plugin/plugin.json` is the sole owner of the plugin version; bump it whenever shipped skills change so managed plugin installs pull updates.

## Verification

Run before committing or opening a pull request:

```sh
npm test
```

If Claude Code is installed locally, also run:

```sh
claude plugin validate --strict .
```
