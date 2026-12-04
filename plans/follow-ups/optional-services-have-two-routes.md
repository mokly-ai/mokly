# Optional services keep a route that never runs

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch `calummoore/agents-panel-m6-agent-logins-muqf`, the wider fix of review finding 410, split off from its direct fix.
- **Location:** `crates/mkc-api/src/dispatch.rs:80-100` (`dispatch_target` and its match), `crates/mkc-api/src/endpoints.rs:47-56` (the GitHub and billing branches of `action`), `crates/mkc-api/src/platform/_tests_/dispatch_tests.rs`, and `crates/mkc-api/src/_tests_/endpoints_tests.rs`.
- **Reason:** The fix reshapes the dispatch of GitHub and billing, which the branch that found it did not change.

- **Terms:**
  - **Optional service:** a part of the API that runs only with its configuration: GitHub, billing, preview sign-in and agent logins. Without it, its operations answer 503 `operation-unavailable`.
  - **Gate:** `dispatch_target`, which sends an optional operation to its service, or refuses it, before the standard parser runs.
  - **Standard parser:** `endpoints::action`, which turns every other operation into a typed command.
- **Background:**
  - The gate returns for every GitHub and billing operation, so the branches of the standard parser that classify those operations never run in the product. The inventory tests still check those branches.
  - The agent login operations had the same unused branch until 2026-12-04, when the review of the agent logins branch deleted it and made the two inventory tests skip the login operations, as they already skip uploads.
  - So each new optional service must remember to add no parser branch, or to add a skip to two tests.
- **Problem:** The standard parser can classify operations that the gate already owns, so the code keeps routes that never run and tests that check them.
- **Impact if no action:** A change can break the live route of an optional service while an inventory test of the dead route still passes, and a reader traces one decision in two places.
- **Root question:** How does each operation get exactly one live route, by construction?
- **Options:**
  - **A.** Delete the GitHub and billing branches of the standard parser and skip those operations in the two inventory tests, as the agent logins branch did. Effort: Small.
  - **B.** Make the standard parser take a type that only the gate's `Standard` result creates, so it cannot see an operation that a service owns. Move the inventory checks of optional operations to the live dispatcher. Effort: Medium.
  - **C.** Define each operation with its handler in one exhaustive function that both the dispatcher and the tests use. Effort: Large.
- **Left out:** Keeping the unused branches as a fallback, because they never run. A lint for the class, because B removes the case with a type.
- **Wider fix:** B, or C. A list of skipped services in the tests must know each service, so A is a direct fix.
- **Previous examples:** The agent login branch of `endpoints::action`, deleted on 2026-12-04.
- **Recommendation:** B. It removes the unused routes of every optional service without a registry rewrite.
- **Action:** fix after merge, apply B, because it changes the dispatch of GitHub and billing outside the branch that found it.
