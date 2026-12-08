# Test dispatchers list every service

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the review of `calummoore/agents-panel-m34-open-pull-request-nler`, a problem outside its scope.
- **Location:** `crates/mkc-api/src/dispatch.rs:45-60` (`ApiDispatcher`), and the tests that build it by hand: `crates/mkc-api/src/_tests_/configuration_tests.rs:101`, `cookie_tests.rs:142`, `desktop_grant_api/support.rs:147`, `dispatch_tests.rs:222`, `preview_queue_tests.rs:222`, `proxy_tests.rs:45` and `return_to_tests.rs:127`.
- **Reason:** The change touches seven test files of other features, and no defect follows from the copies today. Each new field makes one more copy, so the fix gets larger with each route.

- **Terms:**
  - **`ApiDispatcher`:** the struct in `crates/mkc-api/src/dispatch.rs` that holds one field for each service of the REST API and sends each request to its service.
- **Background:** Seven unit-test files build an `ApiDispatcher` with a struct literal. Each literal names every field. The fields include optional services, such as `agent_logins`, `github`, `billing` and `pull_requests`.
- **Problem:** Each new service field of `ApiDispatcher` must be added to all seven literals. The branch that added Open pull request added `pull_requests: None` to each of them.
- **Impact if no action:** Each new route edits seven unrelated test files, which adds merge conflicts between parallel branches and review noise.
- **Root question:** How does a test build a dispatcher without naming each service?
- **Options:**
  - **A.** Add one test helper that builds an `ApiDispatcher` with a test double or `None` for each service, and let each test change only the fields that it needs with struct update syntax. The helper itself must still name each field once. Effort: Small.
  - **B.** Build the test dispatchers through `ConfiguredApplicationFactory`, as the agent session tests do in `crates/mkc-api/src/agent_sessions/_tests_/support.rs:199-203`, so that the composition chooses each service. The seven unit-test files then need Postgres and the settings that the factory reads. Effort: Medium.
- **Left out:** A `Default` for `ApiDispatcher` in production code, because production must name each service, and a default service would hide a missing one.
- **Wider fix:** A, because one helper removes the copies for each later field.
- **Previous examples:** Commit `a3a711ef6` added `agent_sessions` and commit `bfe2477ba` added `agent_logins` to each literal, and `e78e1af5f` added `pull_requests`. `plans/follow-ups/api-tests-repeat-github-installation-fixtures.md` records the same class for the test seeds.
- **Related:**
  - `plans/follow-ups/api-tests-repeat-github-installation-fixtures.md`: the same class, copies of one test set-up in many files.
  - `plans/follow-ups/composed-workers-tested-through-copies.md`: the same cause. It asks Cal for a rule in the shared `testing` skill: at least one test runs the instance that the composition root builds. Option B here follows that rule. Neither item waits for the other.
- **Recommendation:** A. It removes the copies with the least change to the tests.
- **Action:** fix after merge, apply A, because it touches the tests of other features and fixes no defect.
