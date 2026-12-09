# Preview capture is unchecked after workspace sources

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-24, from the post-merge task of the deleted plan
  `plans/source-packages.md`, on the branch
  `calummoore/mokly-website-redesign-plan-v2-xnnj`.
- **Location:** None.
- **Reason:** A preview capture compares a pull request with `main`, so it
  can prove the fix only after the fix is on `main`.

- **Terms:**
  - **Preview capture:** the job "Capture unprivileged PR catalogue" of the
    Preview workflow (`.github/workflows/preview.yml`). It builds this
    repository's cloud mockup catalogue with a Changes comparison against
    `origin/main`, and `infra/scripts/capture-catalogue.py` rejects an upload
    without a comparison, as `docs/protocol/cloud/preview-capture.md` says.
  - **Workspace package sources:** the Mokly rule in
    `docs/protocol/mokly-comparison-packages.md` that loads a workspace
    package's source file where its export names a built file. Git holds no
    built files, so a base render needs this rule.
- **Background:**
  - From #350 (2026-11-20) until this change, every labelled preview failed.
    The base render could not resolve `@mokly/ui/...` imports, the CLI
    published without Changes, the capture failed with
    `Catalogue capture failed: mokly-upload.json baseRef does not match the capture`,
    and the seed job then failed with `catalogue missing`.
  - Locally, after the change, a build against a base commit printed no
    `base` diagnostic and wrote 6,286 files with ready Changes, against 2,646
    files without Changes before.
- **Task:** Add the `preview` label to a pull request whose base `main`
  holds the change. Check that the jobs "Capture unprivileged PR catalogue",
  "Deploy or remove preview workloads" (with its step "Seed the preview
  sample project") and "Preview required" pass, and that the preview shows
  Changes.
- **Impact if no action:** A preview failure from another cause, such as the
  cloud runner's base install, stays unseen until the next labelled pull
  request.
- **Needs:** The change merged into `main`, and a pull request with the
  `preview` label.
- **Done when:** A dated result names the pull request, the Preview workflow
  run, and the result of each of the three jobs.
- **Related:**
  - [`plans/follow-ups/preview-pull-request-target-startup-failure.md`](https://github.com/mokly-ai/mokly/blob/f44456779a6728269a41c26433df633c8d2a1d86/plans/follow-ups/preview-pull-request-target-startup-failure.md),
    which #705 resolved on 2026-12-04: work that waited. The capture job and
    the deploy job of the task run only on `pull_request_target`. GitHub
    stopped every run of that event at startup until 2026-12-04. Such runs have
    passed since run 47325384945 at 11:27 UTC on 2026-12-04, so the task no
    longer waits.
  - `plans/follow-ups/preview-proof-runs-not-recorded.md`: its labelled-PR run
    also records the capture, the seed step and **Preview required**, so one run
    can serve both items.
