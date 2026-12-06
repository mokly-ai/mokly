# rpc-error logs the code status, not the answer

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-05, from the review of branch `calummoore/mokly-connect-201-d-connect-routes-o7bs`, round 1, finding 362. That branch applied the direct fix, option A, and split off this wider fix.
- **Location:** `Cargo.toml:44` and the `rpc-error` and `rpc-error-derive` entries of `Cargo.lock` (the pin), `crates/mkc-api/src/response.rs:32-48` (`failure`), with the record update of option A at `:41-43`, `crates/mkc-api/src/_tests_/error_tests.rs:94-108` (`failure_logs_the_reason_status`), `crates/mkc-api/README.md:584`, `crates/mkc-api/src/router.rs:208`, and these files of `futex-ai/rpc-error` at rev `ecf4e367342138911b9f45dbb97f73c9534c3136`: `crates/rpc-error/src/axum.rs:21-30` and `:48-88`, `crates/rpc-error/src/runtime.rs:240-250`, `crates/rpc-error/src/actix.rs:29-38` and `:86-143`, `crates/rpc-error/tests/axum_adapter.rs`, `crates/rpc-error/tests/actix_adapter.rs`, and `AGENTS.md:8-9`.
- **Reason:** The fix changes the separate `futex-ai/rpc-error` repository and then its pin, and option A already makes the API log the right status.
- **Category:** Code structure.

- **Terms:**
  - **Reason:** the stable kebab-case `reason` of the API's error envelope, such as `connect-unsupported-version`.
  - **`rpc-error`:** the public Rust library `futex-ai/rpc-error`, pinned by git rev at `Cargo.toml:44`, which renders the error envelope and writes the error log line.
  - **Error log line:** the `RPC Error` line that the `log_errors` middleware of `rpc-error` writes for each error answer, with the fields `status`, `code`, `reason` and `request_id`.
  - **Log record:** the public `RpcErrorLog` value of `rpc-error`, at `crates/rpc-error/src/runtime.rs:17-32`, which the adapter puts in the response extensions and the logger reads.
  - **`reason_status`:** the function at `crates/mkc-api/src/response.rs:19-29` that gives the HTTP status of each reason. On 2026-12-04, the Connect plan made it the one source of these statuses.
- **Background:**
  - Most reasons answer with the standard status of their code. Four reasons carry their own status, as the HTTP column of the reason catalogue in `docs/protocol/cloud/rest-api.md` gives:
    - `connect-unsupported-version` and `upload-unsupported-version`: code `failed-precondition`, status 426 in place of 400.
    - `upload-expired`: code `failed-precondition`, status 410 in place of 400.
    - `upload-timeout`: code `deadline-exceeded`, status 408 in place of 504.
  - `RpcError::into_response` of the pinned `rpc-error`, at `crates/rpc-error/src/axum.rs:21-30`, builds the log record at `:25` and puts it in the response extensions at `:27`. `log_record` at `crates/rpc-error/src/runtime.rs:240-250` takes the `status` of the record from the standard status of the code, at `:244`.
  - The router of the API wraps every route in `rpc_error::axum::log_errors`, at `crates/mkc-api/src/router.rs:208`. `log_response` at `axum.rs:48-56` reads the log record, and the log line takes `status = record.status`, at `:62` and `:78`.
  - The Actix adapter of `rpc-error` works in the same way. `error_response` at `actix.rs:29-38` stores the log record. The logger reads it at `:96`, or builds it from the error at `:100`, and it logs `record.status` at `:119` and `:132`. No crate of this repository uses Actix.
  - The API renders every error answer through `failure()` at `crates/mkc-api/src/response.rs:32-48`. It takes the status from `reason_status` at `:38`, calls `rpc.into_response()` at `:39`, and sets the response status at `:40`.
  - Before option A, the log line kept the standard status of the code. On 2026-12-05, a reviewer sent an unsupported link version on loopback. The answer was 426, and the log line of that request said 400. The same path logged 400 for each 426 and each 410, and 504 for each 408. Normal use met two of them: a closed upload attempt answers 410, and an old CLI gets 426.
  - The branch that found this problem applies option A. `failure()` also sets the `status` of the log record to the status that it answers, at `:41-43`. `crates/mkc-api/README.md:584` says that `failure` writes that status into the log record.
  - The unit test `failure_logs_the_reason_status` at `crates/mkc-api/src/_tests_/error_tests.rs:94-108` renders the 426 of `connect-unsupported-version` through `failure()`. It passes the response to `rpc_error::axum::log_response`, and its `StatusVisitor` at `:128-141` reads the logged `status` through `record_u64`. It asserts 426 for the answer and for the log line.
  - So after option A, no error answer of the API logs a wrong status. This item names no other caller of `rpc-error` that sets its own status.
  - `crates/mkc-catalogue-server/src/router.rs:64` also uses `log_errors`. The catalogue server sets no status after the adapter, so its log line is right.
  - The protocol of `rpc-error`, `docs/protocol/rpc-error/README.md` at the pinned rev, says that middleware logs must include the HTTP status, at lines 202-206. It also says that each code maps to one HTTP status, at line 85.
  - The API writes no access log. So the error log line is its only log entry with the status of an error answer.
- **Problem:** The API works around the library. The upstream `log_response` logs `record.status`, which `RpcError::into_response` sets from the code, not the status of the response. So a caller that sets its own status must also change the record, as `failure()` does at `response.rs:41-43`. The Actix logger logs the same field.
- **Impact if no action:** The API keeps its workaround, the record update in `failure()`, which the unit test guards. For any other caller that sets its own status, the `status` of the log record and the status of the answer disagree. The logger then logs the status of the record.
- **Root question:** How can the loggers of `rpc-error`, for Axum and for Actix, report the HTTP status that the caller received?
- **Options:**
  - **B.** Change the Axum logger of `rpc-error` to log the status of the final response, not `record.status`. Change the Actix logger in the same way, in both of its paths, at `actix.rs:96` and `:100`. The loggers then follow every status that a caller sets. Cost and risk: the owners of `futex-ai/rpc-error` must accept the change. `RpcErrorLog.status` still holds the status of the code, so after B the log record and the log line differ. Effort: Medium. The steps to land it:
    1. Open a pull request to `futex-ai/rpc-error`. Add a test for each adapter that a status set after the render reaches the log line, in `crates/rpc-error/tests/axum_adapter.rs` and `crates/rpc-error/tests/actix_adapter.rs`.
    2. Run the checks of that repository. Its CI and `cargo xtask check` must pass. Then run `cargo xtask review`, the AI review of the local diff against `origin/main`. Lines 8-9 of its `AGENTS.md` ask for both commands.
    3. Merge that pull request.
    4. In this repository, set the new rev at `Cargo.toml:44`. Commit the changed `rpc-error` and `rpc-error-derive` entries of `Cargo.lock`.
    5. Remove the record update of option A at `crates/mkc-api/src/response.rs:41-43`, and remove `RpcErrorLog` from the import at `:6`. Change the last sentence of the `response.rs` entry at `crates/mkc-api/README.md:584`, which says that `failure` writes the status into the log record.
    6. Keep the unit test `failure_logs_the_reason_status` as it is. It reads the logged status through `rpc_error::axum::log_response`, so it passes unchanged under B.
  - **C.** Add a status override to the response builder of `rpc-error`. Use it for both the HTTP status and the log record in the HTTP adapters. This changes the library interface. Effort: Large.
  - **D.** Add one `map_response` layer in `crates/mkc-api/src/router.rs`, inside `log_errors`, that copies the final response status into the attached log record. It covers only this repository, not the library or its other callers. Option A makes it unnecessary, because every error answer of the API goes through `failure()`. Effort: Small.
  - **E.** Declare the HTTP status of a reason in the variant attribute of the `rpc-error` derive. The library then uses one status for the response and the log record. The reason catalogue of the derive then replaces `reason_status` as the one status source. It needs a change and a release of `futex-ai/rpc-error`, and a pin update. It also changes the rule of `rpc-error` that each code maps to one HTTP status. Effort: Large.
- **Left out:**
  - Change the standard code of these reasons: it breaks a requirement that stays. No standard code of `rpc-error` has status 426, at `crates/rpc-error/src/code.rs:69-86`. The Mokly CLI reads 426 to tell the user to update, at `crates/mokly-cli/src/connect/exchange.rs:155`.
  - Change nothing, and keep option A as the only fix: it fails the goal. Each other caller of `rpc-error` that sets its own status still logs the status of the code.
  - A logger of the API in place of the library log line: it fails the goal. It changes only the log of the API, not the loggers of the library.
  - A test that sends every catalogue reason through `failure()` and compares the two statuses: alone, it only detects the problem. Beside A or B, it is a test for the class, which needs the user.
- **Wider fix:** B. The logger reads the status of the response that it reports, so no status that a caller sets can make the log line wrong.
- **Previous examples:** `failure()` once set the 426, 408 and 410 statuses of the three upload reasons after the adapter built the log record. So their log lines were wrong in the same way, as [the earlier `failure()` on `main`](https://github.com/mokly-ai/mokly/blob/218468b1e5ddebe420a6b21bc3f15081825d6f87/crates/mkc-api/src/response.rs#L22-L36) shows. On 2026-12-04, the Connect plan replaced that code with one status function.
- **Related:** `plans/follow-ups/smoke-helper-expects-code-status.md`: the same cause. The smoke helper also takes the status of an error answer from its code, not from its reason. The two fixes are separate and do not conflict.
- **Recommendation:** B. It fixes the logged status in the library, for every caller and both adapters, and it removes the record update of A from `failure()`. If the owners of `futex-ai/rpc-error` do not take the change, A stays, and this item is deleted.
- **Action:** fix after merge, apply B, because it changes the separate `futex-ai/rpc-error` repository and its pin.
