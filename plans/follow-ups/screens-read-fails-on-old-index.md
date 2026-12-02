# The Screens read fails on an old stored index

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the outside-the-scope list of the review of the branch `calummoore/disallow-screen-children-sdkp`.
- **Location:** `crates/mkc-api/src/viewer/service.rs:92-99` and `crates/mkc-publications/src/stored_index.rs:19-28`, `:92-99`.
- **Reason:** The error path predates the branch, which only made it reachable for more stored publications, so its fix belongs to the cloud API on its own.

- **Terms:**
  - **Screens read:** the viewer API operation `listScreens`, which lists a publication's screens from its stored catalogue index, as `docs/protocol/cloud/viewer-read-model.md` describes.
  - **Stored index:** the `mokly-viewer/index.json` file that the receiver accepted at upload time and the API loads again for each read, through the reader in `crates/mkc-publications/src/stored_index.rs`.
- **Background:**
  - The API loads the stored index with `self.indexes.load(&file.key).context("read accepted catalogue index")?` and projects its screens.
  - On 2026-12-01 the cloud receiver moved to catalogue index 10 only. The reader in `crates/mkc-mokly-contract/src/index.rs` rejects any other version, and `stored_index.rs:92-99` returns `Error::Invalid(UnsupportedVersion)` for it.
  - Publications that the cloud accepted before that change hold index 9. The decision in `docs/protocol/cloud/mokly-artifact-compatibility.md` (the cloud converts no stored publication to a new format) keeps them as they are, and `docs/ops/deploy.md` gives the reset that removes old publications.
  - `docs/protocol/cloud/viewer-read-model.md` says "Store and file-store failures return `internal-error`".
- **Problem:** When a stored index fails to parse, as an index 9 publication now does, the `.context(...)?` turns the reader error into an internal error, so the Screens read answers 500 and not a typed state that the app can show.
- **Impact if no action:** In an environment that has not reset its stored publications, every older publication's screen list fails with a generic server error until the catalogue is published again with a CLI that writes index 10, such as Mokly 0.25.0 or a workspace build of this repository.
- **Root question:** How does a read of a publication whose stored index this API can no longer read tell the reader what to do?
- **Options:**
  - **A.** Map an `IndexReadError::Invalid` from the stored index to a typed API failure, as `crates/mkc-publications/src/check_delivery.rs:107-111` already maps it to `Error::Validation` for the Changes check. Choose the reason, update the reason catalogue in `docs/protocol/cloud/rest-api.md`, the OpenAPI document, the `internal-error` rule of `viewer-read-model.md`, and the app's handling, and test it with a stored index 9. Effort: Medium.
  - **B.** Change nothing, and reset each stable environment's publications with the reset of `docs/ops/deploy.md` when it deploys index 10. Effort: Small.
- **Left out:** Reading index 9 again in the API, because the decision in `mokly-artifact-compatibility.md` says that a format change replaces every reader of the old format and that the cloud converts no stored publication.
- **Wider fix:** A, applied to every read of a stored artifact, such as the same `.context` pattern in `crates/mkc-publications/src/completion.rs:131`.
- **Previous examples:** `crates/mkc-publications/src/check_delivery.rs:107-111`, which already maps the same error to a typed failure.
- **Related:**
  - `plans/follow-ups/stored-index-blocking-adapter.md`: it names the same `service.rs` call and `stored_index.rs`.
  - `plans/follow-ups/screen-page-memory-bound.md`: it names the same `listScreens` code.
- **Recommendation:** A. A typed failure lets the app tell the reader to publish again, as the Changes check already does for the same error.
- **Action:** ask the user, because A changes the `internal-error` rule of `viewer-read-model.md`, which is a requirement.
