# Optional services keep a route that never runs

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch `calummoore/agents-panel-m6-agent-logins-muqf`, the wider fix of review finding 410, split off from its direct fix.
- **Location:** `crates/mkc-api/src/configuration.rs:48-73` (`dispatch_target`) (`dispatch_target`), `crates/mkc-api/src/dispatch.rs:77-81` (the desktop grant return), `:87-104` (the gate match) and `:264-267` (the `Endpoint::DesktopGrant`, `Endpoint::GitHub` and `Endpoint::Billing` arms), `crates/mkc-api/src/endpoints.rs:23-25` and `:60-68` (the variants and branches), `crates/mkc-api/src/_tests_/endpoints_tests.rs:14` and `:42`, and `crates/mkc-api/src/platform/_tests_/dispatch_tests.rs:18`, `:34-36` and `:76-81`.
- **Reason:** The fix reshapes the dispatch of GitHub, billing and desktop grants, which the branch that found it did not change.

- **Terms:**
  - **Optional service:** a part of the API that runs only with its configuration: GitHub, billing, preview sign-in and agent logins. Without it, its operations answer 503 `operation-unavailable`.
  - **Gate:** `dispatch_target`, which runs before the standard parser. For GitHub, billing and agent logins it sends the operation to its service or refuses it. For preview sign-in it returns `Standard`, so the preview sign-in branch of the parser runs in the product.
  - **Standard parser:** `endpoints::action`, which turns every other operation into a typed command. When it has no branch for an implemented operation, it returns `OperationUnavailable`.
  - **Inventory tests:** `every_document_operation_dispatches_exactly_when_implemented` in `_tests_/endpoints_tests.rs:14` and `every_implemented_platform_operation_executes_a_handler` in `platform/_tests_/dispatch_tests.rs:18`, which run the standard parser over every operation.
- **Background:**
  - The gate returns for every GitHub and billing operation, and `dispatch` returns for both desktop grant operations before the gate. So the parser branches, the `Endpoint::GitHub`, `Endpoint::Billing` and `Endpoint::DesktopGrant` variants, their arms in `dispatch.rs` and their test arms never run in the product. The inventory tests still check them.
  - The agent login operations had the same unused route until commit `fca1110ef` deleted it and made the two inventory tests skip the login operations, as they already skip uploads.
  - So each new optional service has two choices today: a parser branch that never runs, or a skip in both inventory tests, because without either the tests fail.
- **Problem:** The standard parser can classify operations that the gate or the desktop grant return already own, so the code keeps routes that never run and tests that check them.
- **Impact if no action:** A change can break the live route of such a service while an inventory test of the dead route still passes, and a reader traces one decision in two places.
- **Root question:** How does each operation get exactly one live route, by construction?
- **Options:**
  - **A.** Delete the GitHub, billing and desktop grant branches of the standard parser, their variants, their arms and their test arms, and skip those operations in the two inventory tests, as `fca1110ef` did for agent logins. Effort: Small.
  - **B.** Make the standard parser take a type that only the `Standard` result of the gate creates, and route desktop grants through the gate, so the parser cannot see an operation that a service owns. Move the inventory checks of those operations to the live dispatcher. Effort: Medium.
  - **C.** Define each operation with its handler in one exhaustive function that both the dispatcher and the tests use. Effort: Large.
- **Left out:** Keeping the unused branches as a fallback, because they never run. A lint for the class, because B removes the case with a type.
- **Wider fix:** B. It removes the case with a type at a Medium cost, where C rewrites every route for the same result. A must know each service, so it is a direct fix.
- **Previous examples:** The agent login route of the standard parser, deleted in commit `fca1110ef`.
- **Related:** `plans/follow-ups/billing-routing-split-across-three-places.md` also removes the `Endpoint::Billing` marker and its test arm, as part of one billing service selection. Do the two together, or let the first one done remove the marker for both. `plans/follow-ups/agent-handler-choice-kept-in-two-lists.md` gives every operation one exhaustive handler-kind match and keeps the typed parsers. It combines with option B here, which keeps the parser from seeing the operations of an optional service. Do the two together.
- **Recommendation:** B. It removes the unused routes of every optional service without a registry rewrite.
- **Action:** fix after merge, apply B, because it changes the dispatch of GitHub, billing and desktop grants outside the branch that found it.
