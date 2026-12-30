---
name: council
description: Convene an adversarial multi-agent design council until unanimous verdict on architecture, root-cause fixes, security, or performance strategy.
disable-model-invocation: true
---

# Adversarial design council

Run an adversarial multi-agent design council to settle high-stakes architecture, root-cause, security, or performance decisions before writing code or issues. For pull request diffs use `review-pr` instead.

Read [`references/orchestration.md`](references/orchestration.md) for harness subagent mappings and Round 1 / Round 2+ brief templates.

## Quorum and coverage

- **Four members by default:** the coordinator is a full auditing, debating, and voting member (never a passive secretary) plus **three** independent read-only councilors running in isolated contexts.
- **Model and effort:** default to the coordinator's model and `high` effort unless the user specifies different models, effort levels, or headcount. Declare exact model and effort in every councilor brief.
- **Full-scope coverage (no silos):** every member evaluates the entire problem from Round 1, focusing on its highest-risk core (correctness, invariants, security, algorithms, scale, simplicity). You may assign an optional secondary attack emphasis across genuinely distinct dimensions, never an exclusive lane.
- **No fake independence:** never role-play multiple councilors inside a single context window. If the current harness cannot spawn isolated subagents, stop and ask the user whether to run sequential isolated sessions manually with the generated briefs or abort.

## Engineering bar

- **Prevent failure classes at the highest level that holds:**
  1. Delete or reshape the API so invalid states do not compile.
  2. Enforce invariants with types or exhaustive maps.
  3. Add a fast static check or lint rule.
  4. Add a fast PR impact or budget check for emergent cost, I/O, or latency.
  5. Write a lean behavioral test.
- **Challenge the status quo:** treat today's implementation as a baseline to supersede when proof wins. Every new tier, dependency, check, or abstraction must prove that simpler baselines fail the invariants.
- **Verify directly at the source:** check code, package manifests, git history, configs, live state, threat models, telemetry, or read-only snapshots. Mark any unreachable fact `UNVERIFIED` instead of inferring from assumptions or estimates.
- **Source precedence for product choices:** primary user/stakeholder requirements outrank agent-written docs, and newer decisions supersede older ones.
- **Prove scale and cost claims:** when a decision touches runtime, storage, quotas, responsiveness, caching, or CI, analyze asymptotic complexity, amplification, and real latency or cost trade-offs grounded in measurements or read-only data, without degrading product quality.

## Protocol

1. **Round 1 (blind and independent):** give every councilor the raw problem verbatim, primary file/doc pointers, and verified facts with their checked scope. Label unverified assumptions and external suggestions as hypotheses to falsify, omit coordinator proposals, and require read-only analysis. Run the coordinator's own independent audit in parallel.
2. **Rounds 2..N (unbounded adversarial cross-examination):** compile every position, conflict, asserted constraint, and load-bearing unanimous claim into **one flat audit ledger** with checked scope. Include **no agreed section** so every premise stays open to falsification, deletion, simplification, or inaction. Spawn a **brand-new isolated subagent per councilor** for each round (never continue an earlier round's thread). Every member audits all active claims (especially proofs, math, invariants, and security) and marks each:
   - `CONCEDED` (citing the disproving evidence),
   - `DEFENDED` (with proof), or
   - `BLOCKED` (naming the exact failure mode, simpler alternative, unverified constraint, or missing proof).
3. **Convergence criterion:** impose no artificial round cap. Continue rounds until every member (including the coordinator) returns `CONVERGED` with zero unresolved `BLOCKED` objections. Verify or design out every load-bearing `UNVERIFIED` premise, or unanimously gate or escalate unreachable ones. Settle technical and defaultable details in council; pull only irreducible product, policy, or risk trade-offs into **Open owner decisions**.
4. **Reconvene on new evidence:** if post-convergence code, telemetry, constraints, or owner input breaks a premise or changes the design, run another council round before finalizing or implementing. Never rewrite a converged verdict unilaterally.

## Verdict and handoff

Deliver one concise verdict containing:

1. **Final unanimous design:** settled invariants, module seams, checked scope, accepted `UNVERIFIED` limits, and proof plan.
2. **Killed alternatives:** rejected options and why each failed, so later work never resurrects them.
3. **Open owner decisions:** only irreducible product, policy, or risk trade-offs remaining, each with a grounded default (omit if none).
4. **Next step:** if breaking work into tickets, specify self-contained issue boundaries and execution order; wait for owner confirmation before implementing unless already authorized.
