# Older index screen list logs an error

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the Milestone 5 work of the plan `plans/smaller-catalogue-json.md`, on the branch `calummoore/json-optimisation-plan-4bg8`.
- **Location:** `crates/mkc-api/src/viewer/service.rs:101-103`, `crates/mkc-api/src/error.rs:235-242`, `crates/mkc-api/src/_tests_/severity_tests.rs:17-28`, `docs/protocol/cloud/rest-transport.md:36-37`, `crates/mkc-api/README.md:49-50`, `packages/app/src/viewer/panels/share.tsx:179-186`, `docs/protocol/cloud/viewer-chrome.md:127-133`, `docs/protocol/cloud/viewer-read-model.md:197-202` and `docs/ops/mokly-release-cutover.md:32-37`.
- **Reason:** The recommended option changes the logging requirement of `docs/protocol/cloud/rest-transport.md:36-37`, and no recorded user decision covers that change.

- **Terms:**
  - **Screens list:** The API operation `listScreens`, `GET /v1/projects/{projectId}/publications/{publicationId}/screens`. It lists the screens of a publication that a Share link can point at.
  - **Older index:** A catalogue index that a Mokly release before index version 11 wrote. The cloud keeps such a publication, but it does not read its index.
  - **Share panel:** The viewer panel of the cloud app that makes a link to the publication or to one of its screens.
- **Background:**
  - On 2026-11-30 the user chose that the screens list answers HTTP 503 with the reason `operation-unavailable` for a publication whose stored index has an older version, and that the Share panel then hides its Screen group. `docs/protocol/cloud/viewer-read-model.md:197-202` states the API answer. `docs/protocol/cloud/viewer-chrome.md:127-133` states that Share hides its Screen group. `crates/mkc-api/src/viewer/service.rs:101-103` gives the answer.
  - The Share panel reads the screens list when it opens on a publication with a comparison. The read is at `packages/app/src/viewer/panels/share.tsx:179-186`, and its condition is at line 185. So each open of the panel on an older publication with a comparison gets the 503.
  - `docs/protocol/cloud/rest-transport.md:36-37` requires: "Client errors (4xx) log at warn; internal and unavailable errors (5xx) log at error." `crates/mkc-api/README.md:49-50` repeats the rule. The test `every_error_has_the_status_appropriate_logging_severity` in `crates/mkc-api/src/_tests_/severity_tests.rs` checks that rule for every reason of `ApiError`.
  - A trial change of `OperationUnavailable` to `severity = "warn"` failed that test with this text:

    ```text
    assertion `left == right` failed: operation-unavailable
      left: Warn
     right: Error
    ```

  - Other code also answers `operation-unavailable` by design, and those answers log at error too. `crates/mkc-api/src/configuration.rs:60` refuses an optional operation whose configuration is missing, such as GitHub or billing. `crates/mkc-api/src/dispatch.rs:96` refuses an operation that is not built yet.
  - Some fallback arms also answer `operation-unavailable`, for routes that never reach them. `crates/mkc-api/src/dispatch.rs:276` lists billing, but `dispatch_target` sends billing to the billing service, or refuses it at `configuration.rs:60`. `crates/mkc-api/src/platform/members.rs:218` lists token revocation, but `platform/execution.rs:74` routes it to `platform/tokens.rs:52`. Only a routing defect reaches such an arm.
  - A new upload of the same commit returns the old publication, in `crates/mkc-publications/src/reservation/reserve.rs:68-79`, as `docs/protocol/cloud/publication-upload.md:106-109` requires. `docs/ops/mokly-release-cutover.md:32-37` keeps the older publications as history, and their `listScreens` answers the 503. So a branch gets a readable catalogue only from a new commit.
  - The two log alerts in `infra/terraform/environment/alerts.tf` match only the messages "publication check status" and "billing delivery status". No alert reads every error log.
- **Problem:** The API logs an answer that it gives by design as a server failure. After the deploy of index version 11, each open of the Share panel on an older publication with a comparison adds one error line to the API log. For a branch the lines stop only after a new commit, and they never stop for an older publication that a reader opens.
- **Impact if no action:** The error log holds expected answers beside real failures, so an operator who reads it must filter more lines. No alert fires.
- **Root question:** How does the API keep its error log for real failures when it refuses an action by design?
- **Options:**
  - **A.** Keep the rule. The lines stop for a branch when it publishes a new commit with the new release, and they never stop for an older publication that a reader opens. Effort: Small.
  - **B.** Log `operation-unavailable` at warn. Add `severity = "warn"` to `OperationUnavailable` in `crates/mkc-api/src/error.rs`. Give the reason its own expected severity in `severity_tests.rs`, with one sentence of reason. Change `docs/protocol/cloud/rest-transport.md:36-37` and `crates/mkc-api/README.md:49-50` to say that a 5xx answer logs at error, except `operation-unavailable`, which refuses an action by design and logs at warn. The 503 status stays. Its risk: a routing defect that reaches a fallback arm, such as `dispatch.rs:276`, then also logs at warn. Effort: Small.
  - **C.** Let the publication read say whether its screens can be listed, and let the Share panel skip the screens list for an older publication. It adds a field at the API boundary. It changes `docs/protocol/cloud/viewer-read-model.md`, the OpenAPI document and the panel. It also changes the Share rule of `docs/protocol/cloud/viewer-chrome.md:127-133` and the cutover step of `docs/ops/mokly-release-cutover.md:33-34`. Effort: Medium.
  - **D.** Answer the screens list of an older publication with a 4xx reason, which logs at warn, and let the Share panel hide its Screen group for that reason. It replaces the 503 that the user chose on 2026-11-30. It changes the API reasons, `docs/protocol/cloud/rest-api.md`, the OpenAPI document and the panel. It also changes `docs/protocol/cloud/viewer-read-model.md:197-199`, `docs/protocol/cloud/viewer-chrome.md:127-133` and `docs/ops/mokly-release-cutover.md:33-34`. Effort: Medium.
- **Left out:** A filter in the log pipeline that drops the line. It hides the answer from each reader of the log, also from one who needs it, and it lives apart from the code that gives the answer.
- **Wider fix:** B. It sets the log level of the reason once, so each answer that refuses an action by design logs at warn, at every call site.
- **Previous examples:** None of this class found. The nearest case is `upload-timeout` in `crates/mkc-api/src/upload_error.rs`: its code `deadline-exceeded` is a 5xx code, but the API serves it as 408 and logs it at warn, and `severity_tests.rs:17-22` maps it.
- **Related:**
  - `plans/follow-ups/current-only-screen-list-unavailable.md`: the same 503 for a publication without a comparison. Its option B lists those screens, so fewer requests get the 503. This item changes only how the 503 is logged.
  - `plans/follow-ups/api-status-overrides-copied-by-hand.md`: the same code. Its option B makes `severity_tests.rs` read one table of status overrides. Option B here gives one reason a log level that its status does not set, so the branch that lands second keeps both rules in that test.
  - `plans/follow-ups/share-screen-load-failure-lacks-mockup.md`: the same Share rule. That item copies the rule of 2026-11-30 that hides the Screen group on `operation-unavailable`, and the code `screensUnavailable` that follows it. Options C and D here change that rule, so that item must then follow the new rule.
  - `plans/follow-ups/screens-api-reparses-index.md`: the same code. That item changes the Screens arm at `service.rs:92-110` and quotes the same decision of 2026-11-30. Option D here changes line 102 of that arm.
  - `plans/follow-ups/configuration-answer-for-github-and-billing.md`: a weaker link, the same reason. Option B here also moves the refusals of the operation gate at `configuration.rs:60`, which the screens of that item learn from, to warn.
  - `plans/follow-ups/one-reason-branch-tests-lack-a-contrast.md`: a weaker link, the same reason. Option D here changes the reason that the Share branch treats apart, so the Share tests of that item must follow it.
  - `plans/follow-ups/equal-before-snapshot-version-guard.md`: a weaker link, the same cause. When that work ships after the release that writes index 11, its options A and B both raise the catalogue index number. The stored index read marks every index below the current version as older, at `crates/mkc-publications/src/stored_index.rs:118-119`. So after that raise deploys, publications with index 11 also get the 503, and each open of their Share panel with a comparison logs one more error line.
- **Recommendation:** B. It keeps the answer that the user chose and moves only its log level, for every call site of the reason, with a small change.
- **Action:** ask the user, because B changes the requirement of `docs/protocol/cloud/rest-transport.md:36-37` that every 5xx answer logs at error, and no recorded user decision covers that change.
