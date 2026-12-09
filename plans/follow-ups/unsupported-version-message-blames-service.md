# The 426 message always blames the service

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-17, from the gap list `plans/follow-ups/mokly-upstream-gaps-to-file.md`, which the Mokly 0.18.0 upgrade of the cloud wrote on 2026-11-02 on the branch `calummoore/mokly-cli-upgrade`. The move of Mokly Cloud into this repository split that list into items.
- **Location:** `crates/mokly-cli/src/publish_errors.rs:40`, `crates/mokly-publish/src/error.rs:34`, `docs/protocol/mokly-upload-validation.md:11-18`, and `docs/protocol/mokly-viewer-namespace.md:103-110`.
- **Reason:** The fix changes the 426 message that `docs/protocol/mokly-upload-validation.md` and `docs/protocol/mokly-viewer-namespace.md` require, which the user decides.

- **Source:** Review.
- **Category:** UX wording.
- **Terms:**
  - **Receiver:** a service that accepts the uploads of `mokly publish`, such as Mokly Cloud.
  - **Upload envelope:** the file `mokly-upload.json` at the root of an upload. Its `schemaVersion` is the upload format version, 3 today.
  - **Plan and Complete:** the first and the last request of an upload. Plan sends the envelope, the ownership marker and the catalogue index. Complete asks the receiver to finish the publication after the file uploads.
- **Background:**
  - A receiver answers HTTP 426 when it does not support the format versions of an upload. The CLI maps statuses by value alone and reads no rejection body, as `docs/protocol/mokly-upload-validation.md:11-18` states.
  - On every 426 the CLI prints "The catalogue service does not support this Mokly version. Update the service and try again.", from `crates/mokly-cli/src/publish_errors.rs:40` and `crates/mokly-publish/src/error.rs:34`. `docs/protocol/mokly-viewer-namespace.md:103-110` quotes the same message.
  - Mokly Cloud reads upload envelope 3, ownership marker 3 and one catalogue index version only, and it answers 426 to any other version, in `crates/mkc-mokly-contract/src/manifest.rs:69-78`, `crates/mkc-mokly-contract/src/index.rs:33-42` and `crates/mkc-mokly-contract/src/error.rs:143`. The change that raises the catalogue index to version 11 makes that index version 11, at `crates/mkc-mokly-contract/src/index.rs:15`. After that change, every release before the first that writes index 11 gets 426 from Mokly Cloud. Release 0.25.0 and every earlier release write an older index.
  - So an older CLI, such as 0.17.0, gets 426 from Mokly Cloud and tells its user to update the service, while the user must update Mokly. Each released CLI keeps the message that it shipped with.
  - On 2026-11-30 the user chose that Complete also answers 426, and closes the upload, when the stored index of the upload has an older index version. That happens when the server deploys a newer index version after it accepted the Plan of the upload. `docs/protocol/cloud/publication-upload-exchange.md:166-172` states the rule, and the status line of that page says that the code does not do it yet. The CLI sends the status of Complete to `rejection` at `crates/mokly-publish/src/completion.rs:43`, which maps every 426 to the same error at `:77-85`. So an upload that crosses such a deploy also tells its user to update the service.
- **Problem:** The 426 message names one fix, an update of the service, also when the CLI is the older side.
- **Impact if no action:** A user with an older Mokly follows wrong advice and cannot publish until someone explains the refusal. Each new release with the message adds more CLIs that give the wrong advice later.
- **Root question:** What does the CLI tell the user when the service refuses its versions?
- **Options:**
  - **A.** Keep the message. Effort: Small.
  - **B.** Change the message so that it names both fixes, for example "The catalogue service and this Mokly version do not support the same formats. Update the older of the two and try again." Update both protocol pages and the tests. Effort: Small.
  - **C.** Let the receiver send the versions that it supports, and let the CLI name the older side. The CLI then reads a rejection body, which the protocol rules out today. Effort: Large.
- **Left out:** None.
- **Wider fix:** C, because the CLI then knows which side is older. B is the direct fix.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/upload-plan-index-version-status.md` adds the 426 row for an unsupported index version. Both items change the 426 rules of `docs/protocol/mokly-upload-validation.md`, so one change can carry both answers.
  - `plans/follow-ups/cloud-version-gate-copies.md`: the same gate list. The third Background line of this item copies the receiver version gates, upload envelope 3, ownership marker 3 and one catalogue index version, and that item keeps one statement of those gates. The index 11 merge already added the ownership marker 3 gate to the line here. Neither item waits for the other.
  - The 2026-12-01 [version-guard proposal](https://github.com/mokly-ai/mokly/blob/c55ee81fdb8e61a2a5a8cde724c4dc07eb6bb4d6/plans/follow-ups/equal-before-snapshot-version-guard.md)
    illustrated the same issue. #667 kept the version gates for that layout.
  - [usage-record-format-versions.md](./usage-record-format-versions.md): a weak link, the same gate. Its option A raised the catalogue index number that the cloud gate in `crates/mkc-mokly-contract/src/index.rs` reads, so a released CLI gets the 426 answer. Neither item waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md): a weak link, the same gate. Its step 6 keeps the 426 version gate of `docs/protocol/mokly-upload-validation.md:11-18` before the content check. Neither item waits for the other.
- **Recommendation:** B. It gives correct advice in both directions without a change at the wire. C protects the codebase best, but only for CLIs that ship after it.
- **Action:** decide after merge, because B changes the 426 message that `docs/protocol/mokly-upload-validation.md:16-18` and `docs/protocol/mokly-viewer-namespace.md:108-110` state.
