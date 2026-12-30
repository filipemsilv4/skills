# Evidence capture and GitHub uploads

Load this reference when capturing screenshots, recordings, benchmarks, or uploading media to a GitHub pull request.

## Evidence by change type

| Change type | Required evidence |
| --- | --- |
| Web UI or interaction | Before/after desktop and responsive captures (screenshots when changes fit; scrolling video or scrolled frames when below the fold; video for motion or interaction). |
| Native mobile UI or shared client logic | Platform captures naming OS, build, and actual simulator/emulator or physical device (never fake one device's metrics on another). |
| Backend, permissions, retries, state machines | Behavioral tests and integration output against a real or local backend; include permitted and denied paths for authorization changes. |
| Performance, cost, memory, output quality | Before/after table (`Metric \| Before \| After \| Delta` plus test conditions) and real traces or sample outputs. |
| Docs, CI, or tooling (no user-visible change) | Exact validation command output and one sentence explaining why visual before/after does not apply. |

## Media craft

- Attach only proving media. Avoid redundant side-by-side recordings when screenshots prove the state, and separate proof clips from showcase demos.
- Crop screenshots to the proving area with matched framing and clear labels or arrows.
- In recordings, show navigation into the screen and visible click/tap indicators. Cut or speed up dead waits (`4x` or labeled cuts with a burned elapsed stopwatch), while keeping claimed animations at `1x`.
- For motion changes (transitions, springs, gestures, layout animations), attach an additional slow-motion clip trimmed to the motion and labeled with its speed:

```sh
ffmpeg -i clip.mp4 -vf 'setpts=4*PTS' -an clip-0.25x.mp4
```

- Limit edits to crop, annotation, click indicators, cuts, speed, stopwatch, and redaction. Never fabricate UI mockups as proof.

## Uploading attachments with `gh`

Use `gh pr create --attach` or `gh pr edit --attach` (GitHub CLI automatically uploads files and rewrites matching local Markdown image links in `--body-file`):

```sh
gh pr create --draft \
  --title "Add dark-mode toggle" \
  --body-file /tmp/pr-evidence/body.md \
  --attach "/tmp/pr-evidence/before.png#Settings before" \
  --attach "/tmp/pr-evidence/after.png#Settings after"
```

- **Side-by-side images:** use a Markdown table in `--body-file` referencing the same local paths passed to `--attach` so `gh` rewrites them in one pass:

```markdown
| Before | After |
| --- | --- |
| ![Settings before](/tmp/pr-evidence/before.png) | ![Settings after](/tmp/pr-evidence/after.png) |
```

- **Videos:** GitHub ignores alt text on video attachments; describe each clip in prose and place each attached video on its own line under `Before` / `After` so GitHub renders an inline player.
- **Partial upload failure recovery:** if one attachment fails during `gh pr create --attach`, `gh` still creates the PR, prints its URL, and exits non-zero. Recover with `gh pr edit <pr> --attach <remaining-file>`; never rerun `gh pr create`.
- **Missing `--attach` flag:** if the installed `gh` version does not support `--attach`, state clearly that media was not uploaded, give the local sanitized file paths, and ask the user to upgrade `gh` or drop the files into the GitHub PR editor. Never commit temporary media to git.
- **Sanitize before uploading:** GitHub PR attachments cannot be deleted once uploaded. Confirm zero secrets, tokens, private URLs, or personal data in every frame before running `--attach`.
