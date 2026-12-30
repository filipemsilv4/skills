# Simplification and test-pruning pass

Load this reference when running a periodic deletion pass or reviewing a PR that deletes code or prunes low-signal tests.

## Finding code deletion candidates

Inspect the repository using its own source directories and tooling:

1. **Oversized non-test, non-generated files (>1,000 LOC):**
   ```sh
   git ls-files '*.ts' '*.tsx' '*.js' '*.jsx' '*.py' '*.go' '*.rs' \
     | grep -viE '_generated|generated|fixture|(^|/)tests?/|\.(test|spec)\.' \
     | xargs wc -l | sort -rn | awk '$1 > 1000 && $2 != "total"'
   ```
2. **Complexity suppressions:** `git grep -niE '((eslint|oxlint|biome|rubocop|pylint)[^[:cntrl:]]*disable|allow\(clippy::)[^[:cntrl:]]*complex'`
3. **Dead exports and unused files:** run the repository's dead-code tool (such as `knip`, `ts-prune`, `vulture`, or compiler unused-code checks) and confirm zero callers with `git grep -nw <symbol>`.

Keep intentional platform-specific presentation twins; consolidate duplicated business logic. Delete obsolete code, tests, and docs together.

## Test pruning

- **Protect invariants, never files:** any test file can be trimmed or deleted when its cases are redundant or low-signal (including security, migration, and regression suites), provided every enforced rule and real invariant stays proved elsewhere. Check rule/CI references before trimming a cited test file.
- **High-confidence cuts:**
  - Mock-heavy UI/DOM mirrors asserting props, styles, or mocked callbacks instead of observable behavior.
  - Copy, constant, or type change-detectors that fail on harmless renames without catching real bugs.
  - Tests of trivial wrappers or language built-ins.
  - Flaky real-time waits and brittle UI fake-timer tests.
  - Oversized scale loops when crossing a limit by one proves the same invariant.
- **Triage regression tests (no blind immunity for `fix(...)`):**
  - **Keep** lean behavioral tests that fail when the bug returns.
  - **Rewrite or elevate** real invariants trapped in bloated or heavily mocked tests into a short behavioral test, type, or static check.
  - **Cut and flag** UI/layout mock mirrors that cannot catch real visual bugs, noting missing end-to-end coverage.
- **Abort and surface architectural signals:** revert a cut if removing the test breaks build/CI checks, forces production edits beyond dropping dead exports, or exposes hidden coupling. Record every aborted cut, missing real-app coverage, and slop-generating pattern under `## Surfaced architectural signals` in the PR body so structural debt is fixed at the root.

## Bidirectional review and measurement

Measure before vs. after on affected test suites (test files, test count, LOC, wall time, flaky count, slowest remaining test) and run the repository's static checks and affected suites.

Review test-pruning PRs bidirectionally:
- **Pass A (over-pruning):** verify no enforced rule, security invariant, or live branch lost its only real coverage.
- **Pass B (under-pruning):** inspect the same scope for mock mirrors, change-detectors, or bloated regression tests left behind.
