# GitHub double cannot open a pull request

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the review of `calummoore/agents-panel-m34-open-pull-request-nler`, a problem outside its scope.
- **Location:** `crates/mkc-github-double/src/routes.rs:27-55` (`route`, the recorded route table) and `:36-38` (the method check that refuses each `POST` other than the two token paths), `crates/mkc-github-double/src/error.rs:46` (501 for an unrecorded request), `crates/mkc-github-double/src/mode.rs:58-94` (`Mode`, which keeps counters and hooks) and `crates/mkc-github-double/src/server.rs:34`. The sender: `crates/mkc-github/src/pull_requests.rs`, `UserPullRequests::create`. The browser suite's double: `packages/app/src/_tests_/github-double.ts`.
- **Reason:** No browser spec presses Open pull request yet, so the gap blocks nothing until the Agent tab's specs need it.

- **Terms:**
  - **GitHub double:** `crates/mkc-github-double`, the recorded GitHub that the API's GitHub test suite and the app's browser suite use in place of GitHub. `packages/app/src/_tests_/github-double.ts` starts it for the browser suite. A developer can also run it by hand, as its README says.
  - **Open pull request:** the route `POST /v1/projects/{projectId}/agent-branches/{branchId}/pull-request`. It opens an agent branch's pull request with the GitHub token of the member who presses it.
- **Background:** The double answers each request from a fixed route table. It serves the token routes, the installations, the repositories, the user reads, the check runs under `/repos/` (`checks.rs:14-26`), and the reads of one pull request and one branch under `/repos/`. A method check refuses each `POST` other than the two token paths before the table, with the error `Unrecorded`, which the double answers with HTTP 501. Open pull request sends `POST /repos/{owner}/{repo}/pulls` with the member's token through `UserPullRequests::create`. The local stack of `npm run dev:cloud` starts no double and sets no GitHub setting, so there the route answers `operation-unavailable`.
- **Problem:** The double refuses `POST /repos/{owner}/{repo}/pulls` with 501. `crates/mkc-github/src/response.rs:34` maps each 5xx to `Unavailable`, and the API answers a press with 503 `unavailable`.
- **Impact if no action:** A browser spec of the Agent tab's Open pull request, or a developer who runs the double by hand, cannot open a pull request.
- **Root question:** How do the browser suite and a hand-run double open a pull request without GitHub?
- **Options:**
  - **A.** Let the method check pass `POST /repos/{owner}/{repo}/pulls`, and add a recorded route for it. It answers 201 with a pull request whose head and base come from the request body, in the shape of the existing recorded pull request. To let a test read the body and the token, `Mode` must keep them, and only in-process tests can read `Mode` today, not the browser suite. Effort: Small.
  - **B.** A, and modes for GitHub's refusals of a create, such as a 422 and a 403, so that the specs can show each refusal. The answers must match the refusal reasons of Open pull request. Those reasons wait for an open decision of 2026-12-08, "The refusals of Open pull request". Until it is answered, the route answers `permission-denied` for a 403, `not-found` for a 404 and `internal-error` for a 422. Effort: Medium.
- **Left out:** A double of the route inside each browser spec, because every spec would then copy one recorded answer, and the API's own GitHub suite would still lack it.
- **Wider fix:** None. Each new provider call adds its own recorded route, and a check that every call has one would be a new gate.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/route-tests-replace-the-production-token-source.md`: a production-harness test of Open pull request, which that item leaves out, would need option A here.
  - `plans/follow-ups/github-double-refuses-turn-token-calls.md`: the same code, the method check and the route table of the double, for the App's scoped-token and revoke calls of a turn. One branch can add both recorded routes. Neither item waits for the other.
- **Recommendation:** A. It lets the first browser spec of Open pull request run, and B can follow with the refusal reasons.
- **Action:** fix after merge, apply A, because no browser spec needs the route before the Agent tab's specs.
