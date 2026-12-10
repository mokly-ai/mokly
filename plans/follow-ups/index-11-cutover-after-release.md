# Finish the index 11 cutover after its release

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-10, from the plan [`plans/smaller-catalogue-json.md`](https://github.com/mokly-ai/mokly/blob/fa38118049878def224a704d901dd907fba9f4d6/plans/smaller-catalogue-json.md) of the branch `calummoore/json-optimisation-plan-4bg8`, which its pull request deletes: three of its unchecked post-merge tasks. They raise `MIN_MOKLY_VERSION` with its recovery texts, run the cutover of item 7 A of the plan of W-404 in each stable environment, and record the preview capture again.
- **Location:** `crates/mkc-build-sandbox/src/versions.rs:5-6`, `MIN_MOKLY_VERSION` and its comment. The recovery texts in `packages/app/src/viewer/build-copy.ts:31`, `docs/mockups/src/fixtures/build-copy.ts:15`, `crates/mkc-publications/src/build_check_summary.rs:168`, `docs/protocol/cloud/viewer-builds.md:64`, `docs/protocol/cloud/changes-check-builds.md:48`, `docs/protocol/cloud/cloud-build-runner.md:150` and `apps/site/src/content/docs/cloud/builds.md:47`. Steps 4 to 7 of the section "Index 11 Cutover" of `docs/ops/mokly-release-cutover.md:31-43`. `infra/scripts/record-catalogue-capture.py`, the recordings under `infra/tests/fixtures/catalogue-capture/`, and their description in the section "Catalogue Capture Fixtures" of `infra/tests/fixtures/README.md`, from line 59.
- **Reason:** Each step needs the first npm release that writes catalogue index 11, and that release comes only after the index 11 change merges.

- **Terms:**
  - **Index 11 change:** the pull request of the branch `calummoore/json-optimisation-plan-4bg8`. It moves Mokly to catalogue index 11 and entry detail 5, with one family detail file for each parent and its variants, one release and one cutover.
  - **CLI floor:** `MIN_MOKLY_VERSION` at `crates/mkc-build-sandbox/src/versions.rs:6`, now `"0.25.0"`. A cloud build whose repository CLI reports a lower version ends as `UnsupportedMoklyVersion`.
  - **Recovery text:** the user-facing sentence that names the Mokly version to install when a cloud build ends with `unsupported-mokly-version`.
  - **Stable environment:** main-preview, and production when `MKC_PRODUCTION_ENABLED=true`.
  - **Capture recordings:** the stdout, stderr and exit files of real `mokly publish` runs under `infra/tests/fixtures/catalogue-capture/`, which the capture tests replay.
- **Background:**
  - The Deploy run of the merge commit deploys the receiver and the app with the index 11 change, with no package release. From then on the receiver accepts only catalogue index 11, and the app's viewer reads only entry detail 5.
  - Releases 0.25.1, 0.26.0 and 0.27.0 write index 10. Release 0.25.0 was tagged, but npm has no 0.25.0. On 2026-12-10 no release wrote index 11.
  - The receiver refuses each earlier index with HTTP 426 `upload-unsupported-version` and the message "Update Mokly to a release newer than 0.27.0, then publish again.", at `crates/mkc-api/src/upload_error.rs:23`. That text names the last release that the receiver refuses, so the floor raise does not change it.
  - The cloud build runner takes the first `node_modules/.bin/mokly` from the config directory up to the repository root. It runs `--version` first, and a version below the CLI floor ends the run as `UnsupportedMoklyVersion`. Without a repository CLI, it runs `npm exec --yes --package=@mokly/mokly@latest -- mokly publish`, which no floor checks. `docs/protocol/cloud/cloud-build-runner.md:135-150` states this.
  - Until the floor rises, a cloud build with a repository CLI from 0.25.0 to 0.27.0 passes the floor, gets HTTP 426, and settles as `upload-rejected`. Its card says "Mokly couldn’t accept this catalogue.", at `docs/protocol/cloud/viewer-builds.md:62`, and does not say which release to install.
  - After the floor rises, the same build ends as `unsupported-mokly-version`, whose recovery text names the new floor.
  - The plan of W-404 is `plans/large-catalogue-publication.md` on the branch `calummoore/catalogue-size-plan-to-fit-the-upload-pjqr`, from the workspace "combined optimisations". It closed without a pull request, and the index 11 change carries its answers.
  - On 2026-11-28 the plan of W-404 made this call: the floor rises only after the first release that writes the new index, together with its recovery texts. Its reason: versions advance only through the release pull request, and the toolchain gate ties the floor to the workspace version. Since #646, the `toolchain-pins` check lets the floor name at most the next minor release of `packages/mokly/package.json`, at `xtask/src/policy/build_pins.rs:60-71`.
  - Step 5 of the Index 11 Cutover says: "After the first release that writes index 11 ships, raise the build runner's `MIN_MOKLY_VERSION` to that release, with its recovery texts, in a change of its own."
  - `toolchain-pins` also reads the failure sentence of `unsupported-mokly-version` in `docs/protocol/cloud/viewer-builds.md`, `packages/app/src/viewer/build-copy.ts` and `docs/mockups/src/fixtures/build-copy.ts`. Each must name the floor, at `xtask/src/policy/toolchain.rs:52-61`. So these three change in the same commit as the floor, or the suite `cloud-toolchain-pins` fails.
  - Item 7 A of the plan of W-404, 2026-11-28: "Keep old publications as history, and publish a new commit for each active branch. Document what old links show. The screens read and the check render of old publications still fail." The user's answer was "we're not live yet". Old publications do not matter before launch, so no reset is needed. The rejected options were a reset, an expiry of old publications, a stored viewer for old publications, a format-aware winner rule, a link to the newest catalogue, and a conversion job.
  - Steps 4, 6 and 7 of the Index 11 Cutover, at `docs/ops/mokly-release-cutover.md:31-43`, build that answer:
    - Step 4: keep the ready publications from before the deploy as history. Their links open the viewer's version error. Their `listScreens` answers 503 `operation-unavailable`, so the Share panel hides its Screen group. A rerequest of their GitHub check gives the neutral result. A new upload of the same commit returns the old publication, so a branch gets a readable catalogue only from a new commit.
    - Step 6: publish a new commit of each active branch, the dogfood catalogue included, with that release.
    - Step 7: record the preview capture again with `infra/scripts/record-catalogue-capture.py` against that release.
  - Step 8 runs the publish proof of `docs/ops/deploy.md` with that release. `plans/follow-ups/stable-publish-proof-incomplete.md` holds it.
  - The capture recorder installs npm `latest` through `install_published_cli` at `infra/scripts/record-catalogue-capture.py:23`, and reads no floor. Its success case publishes to the loopback capture receiver. That receiver refuses a Plan whose index is not the index of the Plan fixture `crates/mkc-mokly-contract/fixtures/plan.tar.gz`, at `infra/scripts/catalogue_capture_plan.py:132-152`. So the recorder fails until npm `latest` writes index 11.
  - `infra/tests/fixtures/README.md:61-62` says that the recordings come from the installed `@mokly/mokly@0.18.0`. `infra/tests/fixtures/catalogue-capture/timings-provenance.md` says the same, with the date 2026-11-01. The README says at lines 80-81 that the success case reports 18 uploaded files.
  - The dogfood catalogue is this repository's mockup catalogue under `docs/mockups`, which the root `mokly.config.json` configures. Cloud builds cannot build this repository, because its `node_modules/.bin/mokly` is the unbuilt workspace package. Step 3 of the section Order of the same runbook, at lines 118-133, publishes it from a clean checkout with the built workspace CLI.
- **Task:**
  1. Raise the CLI floor, in a change of its own, after the first npm release of index 11 ships.
     - Set `MIN_MOKLY_VERSION` to that release. Change the comment at line 5, "First release that produced index 10. Raise this when an index 11 release ships.", to name index 11.
     - Change each recovery text to the new floor. The plan of W-404 listed these places on 2026-11-28. The lines below are the lines at the branch head on 2026-12-10:
       - `packages/app/src/viewer/build-copy.ts:31` and `docs/mockups/src/fixtures/build-copy.ts:15`: "Update `@mokly/mokly` to 0.25.0 or later to publish."
       - `crates/mkc-publications/src/build_check_summary.rs:168`: "Update Mokly to version 0.25.0 or later."
       - `docs/protocol/cloud/viewer-builds.md:64`, `docs/protocol/cloud/changes-check-builds.md:48`, and `docs/protocol/cloud/cloud-build-runner.md:150`. The last says "The CLI floor is 0.25.0. Releases 0.25.0, 0.25.1, 0.26.0, and 0.27.0 write index 10", so rewrite its sentence for the new floor.
       - `apps/site/src/content/docs/cloud/builds.md:47`, "must be 0.25.0 or later".
       - `crates/mkc-build-sandbox/README.md:31` and `crates/mkc-publications/README.md:172`.
       - `docs/development/cloud.md:30` and `docs/ops/build-template.md:286` link `MIN_MOKLY_VERSION` and give no number, so they stay.
     - Change the tests that name the floor: `crates/mkc-build-sandbox/src/_tests_/runner/publish_tests.rs` at lines 18, 59-63, 186 and 219, `crates/mkc-publications/src/_tests_/build_checks/summary_tests.rs:64`, `docs/mockups/src/_tests_/builds.test.ts:37`, `packages/app/src/_tests_/build-cards.spec.ts:19` and `packages/app/src/_tests_/viewer/build-copy.test.ts:29`.
     - Change the sample builds at `docs/mockups/src/fixtures/builds.ts:66`, `:96` and `:205`. Each shows a repository CLI of 0.25.0 that passes the version probe. The sample at `:134` shows 0.12.0 in a failed build of `unsupported-mokly-version`, and it stays.
     - Add the new release to the list of releases and their indexes at `docs/protocol/cloud/mokly-artifact-compatibility.md:125-128`.
     - Search `git grep -n "0\.25\.0"` for other copies. The tests of the rule in `xtask/src/policy/_tests_/build_pins_tests.rs` use fixed versions, and they stay.
     - The test repository `mokly-ai/mokly-build-smoke` must use the floor or later, as `docs/ops/build-template.md:280-288` says. Update its `@mokly/mokly` pin and its lockfile to the new release.
     - Run `cargo xtask check --suite cloud-toolchain-pins`, which runs `toolchain-pins`, and the tests of `mkc-build-sandbox`, `mkc-publications`, the app and the cloud mockups.
     - Under option A of `plans/follow-ups/publish-smoke-switch-waits-for-floor.md`, the CI run of this change is the first run in which the publish smoke installs npm `latest`. Under its options B and C, the smoke switches earlier. `plans/follow-ups/publish-smoke-switch-waits-for-floor.md` holds that check and the deletion of the `"0.25.0"` case of the smoke.
  2. Run the cutover of item 7 A in each stable environment.
     - Do not reset a database, and convert no stored publication.
     - List the project branches whose newest ready publication is older than the deploy, with the deployment Postgres credentials, as `docs/ops/check-recovery.md` uses them:

       ```sh
       psql "$MKC_DATABASE_URL" -c "SELECT project_id, branch, max(created_at) FROM publications WHERE state = 'ready' AND expired_at IS NULL GROUP BY project_id, branch HAVING max(created_at) < '{deploy time}' ORDER BY 3 DESC"
       ```

     - `{deploy time}` is the end of the job "Deploy main-preview workloads" or "Deploy production workloads" of `.github/workflows/deploy.yml` in the Deploy run of the merge commit.
     - No source defines an active branch or lists them. Take the candidates from the list, and choose the branches that the team or a customer still reads.

     - For each active branch of that list, publish a new commit with that release. A cloud build project needs a repository CLI at the new floor or later, or no repository CLI. A commit that already has a ready publication returns the old one.
     - Publish the dogfood catalogue when the environment has its project. Use the commands of step 3 of the section Order, from a clean checkout of the release tag `v{version}`, so that the built workspace CLI is the code of that release. Those commands name the old repository `mokly-ai/mokly-cloud`. `plans/follow-ups/dogfood-catalogue-not-published-from-ci.md` moves them to `mokly-ai/mokly`, so use the repository of the project that the environment holds.
     - Open each new publication in the app. Check that the branch address moves to it, as `docs/protocol/cloud/viewer-address-state.md` says.
  3. Record the capture again, against that release.
     - Run `python3 infra/scripts/record-catalogue-capture.py`, then `python3 infra/scripts/record-catalogue-capture.py --check`, from the repository root.
     - Run `python3 -m unittest discover -s infra/tests -p 'test_catalogue_capture*.py'`.
     - Change the release `@mokly/mokly@0.18.0` at `infra/tests/fixtures/README.md:61-62` and in `timings-provenance.md` to the recorded release, with the date. Change the count of uploaded files at lines 80-81 when the success case reports another count.
     - Commit the recordings and the README changes.
- **Impact if no action:** A cloud build with a repository CLI from 0.25.0 to 0.27.0 ends as rejected, and its card does not tell the user to update Mokly. Each branch address keeps the version error until its next commit, and the capture tests keep the streams of 0.18.0.
- **Needs:** The first npm release that writes index 11, which `plans/follow-ups/desktop-release-before-layout-release.md` ships. Write access to `mokly-ai/mokly-build-smoke`. The deployment Postgres credentials of each stable environment. A publishing token of each project that step 2 republishes, or write access to its repository. Network access to npm for step 3.
- **Done when:**
  - `MIN_MOKLY_VERSION` on `main` names the first release that writes index 11, every recovery text names it, and `toolchain-pins` passes.
  - In each stable environment, each active branch and the dogfood catalogue have a ready publication from that release, and the app opens it.
  - The capture recordings come from that release, `--check` passes, and `infra/tests/fixtures/README.md` names the release.
- **Related:**
  - [publish-smoke-switch-waits-for-floor.md](./publish-smoke-switch-waits-for-floor.md): the same floor. Its smoke switch waits for step 1 here, under its option A. Its option B raises the floor before the release, and step 1 here then only checks the value and the recovery texts. Its option C keys the switch on the 426 text, not on the floor.
  - [desktop-release-before-layout-release.md](./desktop-release-before-layout-release.md): the earlier steps of the same cutover. It merges the desktop release and then the npm release that every step here uses. This item waits for it.
  - [stable-publish-proof-incomplete.md](./stable-publish-proof-incomplete.md): step 8 of the same cutover, the publish proof with that release. One window serves both.
  - [cloud-version-gate-copies.md](./cloud-version-gate-copies.md): the same floor. Its **Terms** and **Background** say that the floor is 0.25.0, and step 1 here makes both stale. It also edits `docs/protocol/cloud/cloud-build-runner.md:150-151`. Neither item waits for the other.
  - [infra-readme-misnames-recorded-cli.md](./infra-readme-misnames-recorded-cli.md): the same recorder. It corrects `infra/README.md:291`, which says that the recorder records the workspace CLI. Neither item waits for the other.
  - [dogfood-catalogue-not-published-from-ci.md](./dogfood-catalogue-not-published-from-ci.md): the same dogfood publication. The commands of step 3 of the section Order name the old repository `mokly-ai/mokly-cloud`, and that item moves them. Neither item waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md): the same floor. Its **Terms** entry of the CLI floor says 0.25.0, and step 1 here makes it stale. Neither item waits for the other.
  - [cloud-compatibility-stale-version-claims.md](./cloud-compatibility-stale-version-claims.md): the same floor. Its **Location** names `versions.rs:5-6` and says that the floor waits for this release. Neither item waits for the other.
  - [build-mockups-draw-version-without-progress.md](./build-mockups-draw-version-without-progress.md): the same file. It edits the `cliOutput` calls of `docs/mockups/src/fixtures/builds.ts` that step 1 changes. The branch that lands second keeps the change of the other.
  - [viewer-frames-refuse-desktop-host.md](./viewer-frames-refuse-desktop-host.md): the same pin. Its step 3 also bumps the pin of `mokly-ai/mokly-build-smoke` to the first release that writes index 11. One bump serves both.
  - [mokly-018-release-cutover.md](./mokly-018-release-cutover.md): the same runbook and the same dogfood commands. Its publish proof waits for the same release. Neither item waits for the other.
  - [publish-proof-needs-compatible-release.md](./publish-proof-needs-compatible-release.md): the same cause. Released CLIs get HTTP 426 until the release that this item uses. Neither item waits for the other.
  - [conductive-index-11-cloud-sizes.md](./conductive-index-11-cloud-sizes.md): the same release. Its cloud builds of conductive need a conductive pin at the new floor or later. Neither item waits for the other.
