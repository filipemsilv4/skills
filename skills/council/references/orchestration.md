# Orchestration adapters and brief templates

Load this reference when preparing Round 1 or Round 2+ councilor briefs or mapping subagent primitives across harnesses.

## Harness mapping

State the capability required (fresh context, read-only, exact model and effort) and map it to the active harness:

| Harness | Isolated councilor primitive | Notes |
| --- | --- | --- |
| T3 Code / MCP orchestrator | `delegate_task` (`role: "design"` or `"research"`, `mode: "async"`) | Call `orchestrator_capabilities` once first; pass model and effort in `target`. Launch a new `delegate_task` per round (never `t3_thread_send`). |
| Claude Code | `Agent` tool (read-only subagent) | Specify model if supported; launch fresh `Agent` calls for each round rather than resuming prior agents. |
| Codex / OpenAI agents | `spawn_agent` | Launch fresh agents per round; do not reuse threads across rounds. |
| Single-session / no subagents | None | Stop and ask the user whether to paste the Round 1 briefs into separate sessions manually or abort. Never simulate multiple councilors in one context. |

If a user requests a specific model or effort that the active harness does not provide, report the gap and ask before substituting.

## Round 1 brief template (blind)

```markdown
You are Councilor <N> (model: <provider>/<model>, effort: <effort>) in **Round 1 (blind, independent)** of an adversarial design council.

## Constraints
- READ-ONLY analysis only. Do not edit, create, or delete files.
- Evaluate the entire problem from first principles (no silos).

## Raw problem (verbatim)
> <paste owner request verbatim>

## Primary pointers
- <exact paths, docs, commits, or URLs>

## Verified facts (checked scope)
- <fact + how it was verified>

## Unverified hypotheses to falsify
- <assumption, bound, or upstream suggestion>

## Optional secondary attack emphasis
<dimension (never an exclusive lane)>

Return:
1. Proposed design and invariants
2. Verified findings and any UNVERIFIED gaps
3. Killed alternatives
4. Open risks or irreducible owner trade-offs
```

## Round 2..N brief template (flat ledger)

```markdown
You are Councilor <N> (model: <provider>/<model>, effort: <effort>) in **Round <R> (adversarial cross-examination)**.

## Constraints
- READ-ONLY analysis only.
- Every item below is falsifiable; there is no pre-agreed section.
- Mark every ledger item `CONCEDED` (with disproving evidence), `DEFENDED` (with proof), or `BLOCKED` (exact failure mode, simpler alternative, or missing proof).
- End with `VERDICT: CONVERGED` (zero unresolved `BLOCKED` items) or `VERDICT: NOT CONVERGED` (listing exact `BLOCKED` items).

## Verified facts added since previous round
- <fact + source>

## Flat audit ledger
### L1: <topic>
- <positions, conflicts, asserted constraints, coordinator position>

### L2: <topic>
- <...>
```
