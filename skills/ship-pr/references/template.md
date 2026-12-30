# Fallback PR template

Load this reference when the target repository has no `.github/pull_request_template.md` or when its template omits merge danger, evidence, or friction sections.

```markdown
## In short

<!-- Up to 5 plain sentences: what changes for users or operators, with no code identifiers or review history. -->

Closes #<issue>

## Changes

<!-- Readable in 5 seconds: smallest table, Mermaid diagram, or before/after visual first, then at most a few short bullets explaining non-obvious "why" decisions. Never restate the diff or list changed files. -->

| Area | Before | After |
| --- | --- | --- |
|  |  |  |

## Merge danger

<!-- Omit only for docs-only PRs.
Two-way door: reverting the commit fully undoes the change.
One-way door: migrations, persisted schemas/identifiers, wire contracts, auth boundaries, or outbound side effects a revert cannot undo; name which. -->

**Two-way door.** Blast radius: <adjacent surfaces and callers affected if wrong>.

## Review focus

<!-- Only rejected trade-offs, non-obvious boundaries, or open decisions. Delete this section if none. -->

## Testing

<!-- One entry per claim: exact command or steps, status (passed / failed / blocked / not tested), and behavior covered. Place captures beside the claim they prove. For non-visual UI edits, add "No visual change: <reason>". -->

- `At <sha>` — <command or steps> (`passed`): <behavior proved>.

  <details>
  <summary>Output</summary>

  ```text
  <trimmed output>
  ```

  </details>

<details>
<summary>Development friction</summary>

<!-- Include when genuine friction occurred during work (or when the repo template requires it). Jot notes live in an ignored file; one account per problem, worst first: what happened, where, and evident cause. No suggested fixes or review round counts. Write "None." in an empty list. -->

**Repository and workflow**

- None.

**Local setup**

- None.

</details>
```

## Optional `## Models` section

Include `## Models` only when the repository's template or the user explicitly requests AI attribution:

```markdown
## Models

- `<provider>/<model>` (`<effort>`) — implementation (never list reviewers here; reviewers sign their own comments).
```
