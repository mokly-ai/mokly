# Read the build logs after the swap template merge

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-cloud-build-swapfile-ebbe`, the post-merge task of its plan. Narrowed on 2026-12-01 by the branch `calummoore/mokly-cloud-build-swapfile-v2-en3s`, which did the rest of the task.
- **Location:** `### Environments` under `## Live Evidence` of `docs/ops/build-template.md`, the record "Production rollout to `mokly-build-v11`, 2026-12-01".
- **Reason:** The build log is visible only in a signed-in viewer session, and the agent that did the rest of the task had none.

- **Terms:**
  - **Build log:** the output window of one build in the viewer, with a `$` line before each process that the runner starts and an `exit` line after it.
  - **Test repository:** the private repository `mokly-ai/mokly-build-smoke`, which both environments build, as `## Provision And Enable One Environment` of `docs/ops/build-template.md` says.
- **Background:**
  - Since pull request #631, the E2B build template `mokly-build-v11` turns on a 4 GiB swap file in its start command, and the runner in `crates/mkc-build-sandbox` runs no swap commands. Before it, each build log started its `install` step with `$ sudo -n fallocate -l 4GiB /swapfile`, `$ sudo -n chmod 600 /swapfile`, `$ sudo -n mkswap /swapfile`, and `$ sudo -n swapon /swapfile`.
  - On 2026-12-01, both environments deployed the new runner with the v11 build reference `5m5gmbz75fhg259ko8nj:02c96cec-0e8d-44bf-a107-fba1e63724d8`, through Deploy run 46678585928.
  - The test repository's pull request `mokly-build-smoke#6` at `288b067` then started main-preview build `01a23252-a5ed-7355-991c-1e3ceead76fd` at `https://br-main.preview.mokly.ai/mokly-preview/mokly-build-smoke/builds/01a23252-a5ed-7355-991c-1e3ceead76fd` and production build `01a23252-a5c7-752e-8272-d15d5ba75e4a` at `https://mokly.ai/firna/mokly-build-smoke/builds/01a23252-a5c7-752e-8272-d15d5ba75e4a`. Both checks said "Catalogue ready to review.". Nobody read their build logs.
- **Task:** Open both builds above while signed in. Check that the `install` step of each starts with `$ git ls-files -z --` and has no `sudo` line. Add one sentence with the result to the record named under **Location**.
- **Impact if no action:** Nothing changes for builds. The record keeps a gap: it shows from the code and the passing checks, not from the log, that builds run no swap commands.
- **Needs:** A viewer session of each environment with access to the test repository's project.
- **Done when:** The record in `docs/ops/build-template.md` says that both build logs start `install` with the lockfile probe and have no `sudo` line.
