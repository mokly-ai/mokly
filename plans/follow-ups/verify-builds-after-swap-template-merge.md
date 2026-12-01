# Verify builds after the swap template merge

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-cloud-build-swapfile-ebbe`, the post-merge task of its plan.
- **Location:** `### Environments` under `## Live Evidence` of `docs/ops/build-template.md`.
- **Reason:** The task needs the merged runner, which only the Deploy run of the merge puts in each environment.

- **Terms:**
  - **Build reference:** `TEMPLATE_ID:BUILD_ID`, the value `builds.template` in the app-config of each environment. It selects one E2B template build.
  - **Test repository:** the private repository `mokly-ai/mokly-build-smoke`, which both environments build, as `## Provision And Enable One Environment` of `docs/ops/build-template.md` says.
- **Background:**
  - Mokly Cloud runs each build in a one-shot E2B sandbox. Since `mokly-build-v11`, the template's start command turns on a 4 GiB swap file at `/swapfile`, removes the workload user's `sudo` grants, and remounts `/` with `nosuid`. The section `## Swap` of `docs/protocol/cloud/cloud-build-template.md` defines this.
  - The same change removed the runner's swap setup from `crates/mkc-build-sandbox`. Before it, the runner ran `sudo -n fallocate -l 4GiB /swapfile`, `sudo -n chmod 600 /swapfile`, `sudo -n mkswap /swapfile`, and `sudo -n swapon /swapfile` at the start of each `install` step.
  - Both environments must run the `mokly-build-v11` build reference `5m5gmbz75fhg259ko8nj:02c96cec-0e8d-44bf-a107-fba1e63724d8` when the merge deploys, so that no build runs without swap. Main-preview moved to it on 2026-11-30 at 23:46Z. Production moves to it just before the merge.
  - Before the merge, a main-preview pull request build on v11 with the old runner, `mokly-build-smoke#6`, said "Catalogue ready to review.". Nobody read its build log.
- **Task:**
  - After the Deploy run of the merge, confirm that its main-preview and production plan jobs render the v11 build reference above.
  - Open one pull request in the test repository. Require "Catalogue ready to review." from the check of each environment.
  - Read the build log of each build, signed in to the viewer. Require that the `install` step starts with `$ git ls-files -z --` and has no `sudo` line.
  - Record the Deploy run, the build IDs, the check IDs and the times under `### Environments` of `docs/ops/build-template.md`.
- **Impact if no action:** A runner or template mismatch after the merge shows only when a large catalogue runs out of memory.
- **Needs:** The merged change deployed to both environments, access to the test repository, and a viewer session of each environment.
- **Done when:** `### Environments` of `docs/ops/build-template.md` holds the post-merge record of both environments with no swap lines in either build log.
- **Related:** `plans/follow-ups/conductive-cloud-build-time-check.md`: the same file and the same template. Both tasks record into `docs/ops/build-template.md`, and the managed conductive build of its step 3 runs on the `mokly-build-v11` template that this task checks.
