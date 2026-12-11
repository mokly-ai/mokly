# Check config path detection on the deployed app

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-10, from the post-merge task of the plan `plans/config-path-detection.md` on the branch `calummoore/determining-mock-path-mfid`, which the pull request of that branch deletes.
- **Location:** `packages/app/src/screens/account/choose-repository-screen.tsx`, `packages/app/src/screens/account/config-path-field.tsx`, `packages/app/src/screens/account/config-path.ts` and the `listConfigPaths` handler: the `Operation::ListConfigPaths` arm at `crates/mkc-api/src/github_dispatch.rs:132` and `config_paths` at `crates/mkc-api/src/github/service.rs:131`.
- **Reason:** The check needs the deployed app and the real GitHub App, which exist only after the merge.

- **Terms:**
  - **Repository step:** the **Choose a repository** step of cloud onboarding, `/:workspace/-/new`. The reader picks a repository, and the step asks for Config path and a project slug.
  - **Config path:** the repository-relative path of the Mokly JSON configuration that cloud builds pass to `mokly --config`.
  - **Found row:** the muted line "Found:" under Config path and the group of small buttons under it, one for each found path. The button of the path that the field holds is pressed and draws a check.
- **Background:**
  - When the reader picks a repository, the app calls `GET /v1/github/repositories/{repositoryId}/config-paths`. The API reads the Git tree of the head of the default branch through the GitHub App, and answers the paths of the files named exactly `mokly.config.json`, at most 20. The paths sort by segment count, then by byte order, so a root configuration comes first. It skips paths with a `node_modules` segment.
  - While the read runs, Config path shows the `@firna/ui` Spinner named "Finding config files", and **Create project** is disabled.
  - The answer fills an unedited field with the first path. With two or more paths, the found row shows every path, with the field's path pressed. A press on another path puts it in the field.
  - No path, an incomplete empty result or a failed read keeps `mokly.config.json` and enables **Create project**.
  - The browser tests run against a recorded GitHub double, so no test reads a real repository.
- **Task:**
  - Use a GitHub repository with `mokly.config.json` in two or more nested folders and none at the root, for example `apps/web/mokly.config.json` and `packages/ui/mokly.config.json`.
  - Install the Mokly GitHub App on it, and open the repository step of a workspace on the deployed app.
  - Pick the repository. Check that Config path shows the loader and that **Create project** is disabled until the read answers.
  - Check that the field then holds the first path of the sort rule. For the two example paths, which have the same depth, byte order puts `apps/web/mokly.config.json` first. Check that the found row lists every path in that order, with the field's path pressed and drawing the check.
  - Press another path. Check that it fills the field and becomes the pressed path.
  - Create the project, and check that its settings show the chosen config path.
- **Impact if no action:** A defect of the real tree read, such as a wrong token scope or a large tree, reaches readers unnoticed, and their first cloud build fails on a wrong default.
- **Needs:** The deployed app and API with the GitHub settings, a GitHub account that can install the Mokly GitHub App on a test repository, and a workspace on the deployed app.
- **Done when:** A dated result names the deployed app revision and the test repository, and confirms the loader, the fill, the found row with every path, a press, and the created project's config path.
