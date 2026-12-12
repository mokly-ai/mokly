# OpenAPI scope reasons are manual

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-12, from `calummoore/add-login-cli-browser-bnbo`, review finding 86 C.
- **Location:** `crates/mkc-api/src/route_scope.rs`, `crates/mkc-api/src/contract/metadata.rs`, `docs/protocol/cloud/rest-api.md` under Reason Catalogue, and `docs/api/README.md` under Error reason inventory.
- **Reason:** The direct fix restores the error lists, so there is time to choose whether to change the contract rule or add a check.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Scope:** A permission, such as `agents:read`, that a credential must hold to use an operation.
  - **OpenAPI:** The generated HTTP API reference that lists an operation's possible errors in its `x-reasons` array.
- **Background:** The API checks each credential against the scope table in `route_scope.rs`. A credential without the required scope gets HTTP 403 with reason `scope-missing`. Rust operation declarations list their exact reasons. The generated document and the app client both use those declarations.
- **Problem:** The review found 24 operations that could return `scope-missing` and omitted it from `x-reasons`. The affected routes were 23 agent operations and the billing overage-limit write. The direct fix added their declarations, so the runtime scope and document remain two facts to maintain.
- **Impact if no action:** A later scope change can leave a reachable error out of the generated API reference and app client.
- **Root question:** How should the API reference keep each scope error in step with the runtime check?
- **Options:**
  - **A.** Keep the explicit reason declarations and use review to check them. A route change still needs both edits. Effort: Small.
  - **B.** Add a generated-document test that checks for `scope-missing` on each implemented operation that can return it. The check catches omissions and keeps the two declarations. Effort: Small.
  - **C.** Expose the scope reason from the shared operation scope check. Have the `DeferredOperations` OpenAPI modifier merge `scope-missing` into the eligible `x-reasons` arrays and remove their hand-written copies. Update the declaration rule in `docs/protocol/cloud/rest-api.md` and `docs/api/README.md`. Effort: Medium.
- **Left out:** Inferring all reasons from response types leaves out failures that come from transport and authentication.
- **Wider fix:** C. The same source determines when the runtime can refuse a scope and when the document lists that refusal.
- **Previous examples:** The build-read scope change needed the same explicit reason entries in `crates/mkc-api/src/contract/builds.rs`.
- **Recommendation:** C. The document gets the same scope rule that the server checks, with no second list to update.
- **Action:** decide after merge, because C changes the explicit declaration rule and B adds a test for the class.
