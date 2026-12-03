# Sidecar store adapters log their error cause

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch `calummoore/agents-panel-m4-session-records-and-rest-n1pn`, review finding 170.
- **Location:** `crates/mkc-store-pg/src/runner/mod.rs` (`blocking`).
- **Reason:** The other adapters that need the helper come with the model gateway milestone of `plans/agents-panel.md`, so the helper waits for them.

- **Terms:**
  - **Opaque store error:** an error type of an `agent-runner` library, such as `runner_receiver::StoreError` or `runner_sidecar`'s `LoginStoreError`, that carries no detail by design.
- **Background:** `PgRunnerStore` implements `runner-receiver`'s `RunnerStore`. It logs the kept error and its source chain once at its boundary, and returns the opaque `StoreError`. The model gateway milestone adds Postgres `LoginStore`, `TokenLock` and `RevocationStore` adapters and a usage sink, whose errors are opaque too.
- **Problem:** Each new adapter would write its own log-and-convert step, and a login store's error chain can hold values that must not reach a log.
- **Impact if no action:** Operators can lose the cause of a gateway store failure, or a later adapter can log a secret.
- **Root question:** How does every adapter over an opaque store error log a safe cause once?
- **Options:**
  - **A.** Move the log-and-convert step of `PgRunnerStore` into one helper in `mkc-store-pg`. Each caller states which part of the chain is safe to log, with the safe-chain rule of `crates/mkc-publications/src/build_worker/reason.rs`. Effort: Small.
  - **B.** Let each adapter log at its own boundary. Effort: Small.
- **Left out:** A side channel to the API's link handler, because the adapter already has the operation and the IDs.
- **Wider fix:** A.
- **Previous examples:** Commit `1f2f00024` added source diagnostics with a safe chain to the cloud build worker.
- **Recommendation:** A.
- **Action:** fix after merge, apply A, because the other adapters do not exist until the model gateway milestone.
