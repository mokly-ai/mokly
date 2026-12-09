# Smoke unit tests need installed packages

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-02, from item 17 of the Mokly 0.18.0 upgrade on the branch `calummoore/mokly-cli-upgrade`. It is the open choice "Test isolation" of the deleted `plans/follow-ups/smoke-refusals-skip-recorded-capture.md`. The upgrade applied option A before the user answered. Updated on 2026-12-02 on the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: a new **Related** link names the capture test item of the same smoke code.
- **Location:** `scripts/cloud/_tests_/publication_smoke_cli_tests.py:28-31` and `:51-53`.
- **Reason:** On 2026-11-02 the user deferred the choice, so the tests keep option A until the user confirms or changes it.
- **Category:** Test.

- **Terms:**
  - **Publication smoke:** the Python test in `scripts/cloud/` that runs the real Mokly CLI against a local API.
- **Background:** The publication smoke reads the CLI version from the installed `node_modules/@mokly/mokly/package.json` at the repository root, as the user decided on 2026-10-12, at `scripts/cloud/publication_smoke_cli.py:20-22`. Since the cloud moved into this repository on 2026-11-17, `npm ci` links that path to the workspace package `packages/mokly`. Before the move, it was the published package in `ts/node_modules`. Two unit tests called that reader on the real checkout.
- **Problem:** Without option A, those two tests fail with `FileNotFoundError` when the root `node_modules` is not installed.
- **Impact if no action:** None while A stays. Without A, a fresh checkout shows two tracebacks and not the one-line fix `npm ci`.
- **Root question:** How do the smoke unit tests run without installed packages?
- **Options:**
  - **A.** The identity test uses a fixed version, and the temporary-directory test stubs the version reader. Only test code changes. The code has this now. Effort: Small.
  - **B.** Read the version once in `smoke()`, after its dependency check, and pass it down. Two scripts change. Effort: Small.
- **Left out:** No change, because the tests keep failing. A skip, because it weakens the tests. A version from the pin in `package.json`, because the user chose the installed package on 2026-10-12.
- **Wider fix:** B. The version then comes from one place in production code.
- **Previous examples:** None found.
- **Related:**
  - [publish-smoke-switch-waits-for-floor.md](./publish-smoke-switch-waits-for-floor.md): a weak link, the same test file. Its option C adds a unit test of the CLI choice of `cli_smoke` to `scripts/cloud/_tests_/publication_smoke_cli_tests.py`. That test must stub `install_published_cli` and `workspace_cli`, because `workspace_cli` fails when the workspace CLI is not built, which is the class of this item. Neither item waits for the other.
  - [cli-smoke-cleanup-capture-test.md](./cli-smoke-cleanup-capture-test.md): the same test. Option A here changes the temporary-directory test, `test_temporary_directory_creates_workspace_context` at `scripts/cloud/_tests_/publication_smoke_cli_tests.py:42`. That item names the same test in its **Location**, and its option D renames it. Its option A adds a test that drives `cli_smoke` in the same file. Today the unit tests there control the dependency check of the smoke by patching `publication_smoke_fixture.Path.is_file`. They make it fail at `scripts/cloud/_tests_/publication_smoke_cli_tests.py:29` and `:36`, and pass at `:43`. A capture test needs the patch of line 43. The branch that lands second keeps the change of the other. Neither item waits for the other.
- **Recommendation:** A. It changes only test code, and the code has it now. B protects the code best.
- **Action:** decide after merge, because the user deferred this choice on 2026-11-02 and no later answer settles it.
