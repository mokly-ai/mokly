# Invalid build branch ends as an infrastructure failure

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the review of branch `calummoore/agents-panel-m37-clip-popover-and-branch-5o20`, a problem that the check of finding 303 found outside that branch.
- **Location:** `crates/mkc-publications/src/build_worker/execution.rs:153-157` and `:172-189`, `crates/mkc-publications/src/build_worker/reason.rs:95-99`, `crates/mkc-publications/src/build_worker/outcome.rs:60-77`, `crates/mkc-publications/src/build_worker/finalize.rs:41-46` and `:97`, `crates/mkc-domain/src/validation.rs:65-82`.
- **Reason:** Its fix depends on the open decision of `plans/follow-ups/branch-rule-differs-from-git.md`.
- **Category:** Product bug.

- **Terms:**
  - **Build route:** `POST /v1/projects/{projectId}/builds` (`requestBuild`). For a `{branch}` body it reads the branch from GitHub (`crates/mkc-api/src/builds/provider_reference.rs:29-35`) and stores the name that GitHub returns, so a name that Git refuses ends `not-found` there. Builds also get branch names from a `{pullRequest}` body, the `pull-request` webhook (`crates/mkc-api/src/github_worker/prepare.rs:149-160`), and the repository's default branch, which is the branch of `push` and `setup` builds and the base of every branch build (`crates/mkc-publications/src/build_scheduler.rs:105-140`).
  - **Build worker:** The job in `crates/mkc-publications/src/build_worker` that runs a stored build. Its `request` function (`execution.rs:172`) validates the branch and the base with `Branch::new(build.branch.clone()).context("validate build branch")?`, which applies the shared Git branch rule `mkc_domain::validation::branch`.
  - **Infrastructure failure:** `AttemptResult::Infrastructure`. `outcome.rs:60-77` retries it after 60, 120, 240 and 480 seconds, and after attempt five ends the build `failed` with the cause `infrastructure`, about 15 minutes later. The viewer then shows "Mokly couldn’t run this build." (`packages/app/src/viewer/build-copy.ts:37`).
- **Background:** The shared rule refuses some names that Git and GitHub accept as branches: `@`, and a name whose inner part ends with `.`, such as `a./b`. Cal chose on 2026-12-04 that the agent start route and the build commands share this rule.
- **Problem:** A GitHub branch named `@` or `a./b` passes every entry point above, because each takes the name from GitHub. The worker's `request` then fails at `Branch::new`, and `execution.rs:153-157` turns the error into `AttemptResult::Infrastructure` with the reason "build request invalid: …". The build retries four times and ends as an infrastructure failure, with no reason that the member can act on. The same holds for a default branch with such a name, which is the base of every branch build.
- **Impact if no action:** A repository with such a branch gets five wasted attempts and a misleading "Mokly couldn’t run this build." for each of its builds.
- **Root question:** How does a build of a GitHub branch that the shared rule refuses end?
- **Options:**
  - **A.** Make the shared rule accept every name that Git accepts, as option B or D of `plans/follow-ups/branch-rule-differs-from-git.md` says. Then every branch that GitHub returns passes `Branch::new`, and this case is gone. Effort: Small.
  - **B.** Keep the rule, and settle such a build at once as a failed build with its own cause. It needs a settled variant in `AttemptResult` (`finalize.rs:41-46`), a migration for the `builds_failure_cause_check` constraint (`crates/mkc-db/migrations/202611011910_build_failure_causes/up.sql`), the cause in `BuildFailureView` (`crates/mkc-api/src/builds/state.rs:58`) and an OpenAPI regeneration, the copy in `packages/app/src/viewer/build-copy.ts`, `docs/protocol/cloud/viewer-builds.md:62` and `docs/protocol/cloud/changes-check-builds.md:21`, and the table at `docs/protocol/cloud/cloud-build-lifecycle.md:154-165`. Effort: Medium.
- **Left out:** Refuse the name at the build route. Only the `{branch}` body passes there; pull requests, webhooks, and the default branch reach the worker by other paths.
- **Wider fix:** A. With one rule that matches Git, no branch from GitHub can fail the worker's check.
- **Previous examples:** `plans/follow-ups/token-mint-422-retries-as-infrastructure.md`, a permanent error at the start of an attempt that retries five times as infrastructure. `plans/follow-ups/agent-start-branch-name-rule.md`, added in commit `377eb69eb` and deleted by commit `057d1d40a`, a branch name that failed only late.
- **Related:**
  - `plans/follow-ups/branch-rule-differs-from-git.md`: option A here is its option B or D, so this item waits for its answer.
  - `plans/follow-ups/token-mint-422-retries-as-infrastructure.md`: the same class in the same file, `execution.rs`.
  - `plans/follow-ups/fetch-head-branch-breaks-build-publish.md`: its option B refuses `FETCH_HEAD` in the shared rule, which would send such a GitHub branch here.
  - `plans/follow-ups/api-byte-limits-read-as-characters.md`: same build input file, `crates/mkc-api/src/builds/input.rs`.
- **Recommendation:** A. It removes the case with a small rule change, while B adds a new failure cause across the database, the API, and the copy for a rare name.
- **Action:** ask the user, because A is an option of the open decision in `plans/follow-ups/branch-rule-differs-from-git.md`, so no option is clearly best before that answer.
