# Build route content type test has two causes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the finding check of review finding 169 on branch `calummoore/agents-panel-m4-session-records-and-rest-n1pn`.
- **Location:** `crates/mkc-api/tests/github/build_api/request_tests.rs:243`.
- **Reason:** The test is on `main`, and the agent session branch does not change it.

- **Background:** REST transport refuses a JSON command whose `Content-Type` is not `application/json` with `validation-failed`. The router checks the header before the dispatcher reads the body.
- **Problem:** The build route's `text/plain` case sends `{}`, which the build command also refuses with `validation-failed`. The test still passes when the router accepts the wrong header.
- **Impact if no action:** A regression that accepts JSON commands sent as `text/plain` on a route other than the session routes passes every test.
- **Root question:** How does a test prove the header check for the build route?
- **Options:**
  - **A.** Send a valid build request body with the `text/plain` header, and keep a separate case for an empty object. Effort: Small.
  - **B.** Rely on the session route's case, which now sends a valid body, because the header check is shared. Effort: Small.
- **Left out:** A unit test of the private `json_body` helper, which the `testing` skill forbids.
- **Wider fix:** None, because the shared `testing` skill states the rule since `Firna-AI/skills` pull request #116 (decision 171 A, merged 2026-12-04).
- **Previous examples:** Review finding 169 on the same branch, for the session start.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, because the test is outside the branch's diff.
