# Smoke-test the build time on mokly.ai

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-03, from branch `calummoore/running-timer-d5qi`.
- **Location:** None.
- **Reason:** The check needs the change deployed to mokly.ai, which happens only after the merge to `main`.

- **Terms:**
  - **Build card:** The card in the Mokly Cloud viewer's stage that shows one cloud build: its title, its reference line, its steps and its output. A build's own address, such as `https://mokly.ai/{workspace}/{project}/builds/{build id}`, shows it.
  - **Reference line:** The line under the card title: the branch or pull request, the short SHA (seven characters of the head commit), then a dot and how long the build ran, such as `5d2e9a1 · 1:42`.
- **Background:** The Build Card section of `docs/protocol/cloud/viewer-builds.md` says that the reference line ends with how long the build ran, once `startedAt` is set. While the build is queued or running the time counts each second by the reader's clock. Once it ends it keeps `finishedAt` minus `startedAt`. A queued build that no worker started shows no time. The app's browser specs check this against a fake build API, not against the deployed API and a real build runner.
- **Task:**
  1. Use a project on mokly.ai whose project read reports `canRequestBuilds`, and whose plan allows publishing (`publishingAllowed`; a private project needs the Team plan). Push a new branch with Automatic builds off, or open a branch that has no publication, no failed newest build and no failed publication, so the stage shows the publishing card "No publications yet". Press Publish this branch.
  2. While the card reads "Waiting to start." and no worker has claimed the build, check that the reference line shows no time. A build that Mokly put back to `queued` after an infrastructure failure keeps `startedAt`, so its card shows "Waiting to start." with a live time; that is correct.
  3. The time starts when a worker claims the build, during Check out. Check that it counts up by one each second while Check out or Install runs.
  4. When the card reads Published this branch, check that the time stays fixed for at least ten seconds. The GitHub check's duration is not a reference, because the check also counts the queue wait.
  5. Narrow the window to 320px, then set 200% text, and check that the short SHA, the dot and the time stay on one line together.
- **Impact if no action:** A difference between the deployed API's `startedAt` or `finishedAt` and the fake API, such as a missing value, would show no time or a wrong time on every build card without a test failing.
- **Needs:** The merged change deployed to mokly.ai, and a project whose plan allows publishing.
- **Related:** `plans/follow-ups/build-time-hour-overflow-narrow-card.md`: the same build card and `.fo-build-commit` group. Its fix changes how the group wraps at narrow widths, which step 5 checks, and it describes the retry that keeps `startedAt`, which step 2 names.
- **Done when:** Each check of the task passes on mokly.ai, or a new follow-up item records the difference that it found.
