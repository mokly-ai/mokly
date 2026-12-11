# No upload status for an unsupported index version

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-10-29, from PR #217 and its completed plan, which put the
  gap outside the scope of its review.
- **Location:** `docs/protocol/mokly-upload-validation.md:22`.
- **Reason:** The rejection table predates PR #217, and the review found the
  gap outside the diff of that change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Plan archive:** the gzip tar that `mokly publish` sends in its Plan
    request. Since PR #217 it always carries the catalogue index,
    `mokly-viewer/index.json`, as its third file.
  - **Rejection table:** the table under "Rejections" in
    `docs/protocol/mokly-upload-validation.md`. It maps each rejection to an
    HTTP status and a CLI category.
  - **Envelope:** `mokly-upload.json`, the upload metadata in the Plan
    archive. Its version is 3.
  - **Ownership marker:** `.mokly-export-artifact`, the list of each built
    file with its digest and size. Its version is 3.
  - **Receiver:** the catalogue service that stores publications, such as
    Mokly Cloud.
- **Background:**
  - The Plan archive holds the envelope, the ownership marker, and
    `mokly-viewer/index.json`. The receiver checks the index's `baseCommit`
    and `base` against the envelope's `baseSha` and `baseRef`.
  - The CLI maps a receiver's status by value alone. A 426 answer stops the
    exchange without a retry and prints "The catalogue service does not
    support this Mokly version. Update the service and try again."
  - `docs/protocol/mokly-upload-validation.md:22` gives 426 for an
    unsupported envelope or a present ownership `schemaVersion` other than 3. A malformed archive gets 400 or 422.
  - Each receiver accepts exactly the index versions that it knows. The
    Mokly Cloud receiver in this repository reads one index version: version
    9 on 2026-12-01, when the smaller catalogue JSON branch stated index 10
    and entry detail 5 in the protocol docs, in
    `crates/mkc-mokly-contract/src/index.rs:30` at that point, and version
    11 with the change that raises the catalogue index to version 11. Its
    parser moves with each new index version.
  - `docs/protocol/mokly-format-versions.md:88` says that a receiver that
    does not support these versions answers HTTP 426. The inventory of
    that page lists the public catalogue index. So
    the 426 answer for an unsupported index version is already a
    requirement. Only the rejection table lacks its row.
  - Mokly Cloud already answers 426 with `upload-unsupported-version` for
    an unsupported index version. Checked on 2026-11-18 at the Cloud `main`
    commit `767be7b2`, when index version 9 was current. In this repository,
    `crates/mkc-mokly-contract/src/index.rs:30-36` turns an index
    `schemaVersion` other than 10 into an unsupported-version error.
    `crates/mkc-mokly-contract/src/error.rs:143` maps that error to 426,
    and line 154 maps it to `upload-unsupported-version`.
  - On 2026-11-30 the user chose that, with the change that raises the
    catalogue index to version 11, Mokly Cloud also answers 426
    `upload-unsupported-version` at Complete when the stored index of the
    attempt has an older version, and closes the attempt. The section
    Completion of `docs/protocol/cloud/publication-upload-exchange.md` states
    it. A row for the index version then covers this Complete answer too.
- **Problem:** The table gives no status for a catalogue index in the Plan
  archive whose version the receiver does not support. Receivers can then
  answer with different statuses, and the CLI shows different messages.
- **Impact if no action:** A user whose release is newer than the receiver
  can see `upload-invalid-bundle` or `upload-failed` instead of the update
  message. This case occurs after each index version change, such as the
  move to version 11.
- **Root question:** What does a receiver answer when the Plan archive holds
  an index version that it does not support?
- **Options:**
  - **A.** Answer 426, as for an unsupported envelope. The CLI then stops
    without a retry and prints the update message. Add the row to the table.
    Effort: Small.
  - **B.** Answer 400 or 422, as for an invalid archive. The CLI reports
    `upload-invalid-bundle`. Add the row to the table. This changes the
    426 rule of `mokly-format-versions.md:89`, which needs the user.
    Effort: Small.
  - **C.** Leave the status to each receiver, and state in the table that
    the receiver chooses it. This changes the 426 rule of
    `mokly-format-versions.md:89`, which needs the user. Effort: Small.
  - **D.** Change the 426 row to cover every versioned file in the Plan
    archive: the envelope, the ownership marker, and the catalogue index.
    Future versioned Plan files then fall under the same row. This changes
    the protocol document only. Effort: Small.
  - **E.** Do D, and make the test receiver in
    `tests/helpers/receiver/ownership.ts` return `unsupported-version` for
    an unknown index version. Add a test for that class. This needs the
    user's approval for a test for the class. Effort: Small.
- **Left out:** A new CLI category for an index version. The CLI maps
  statuses by value, and 426 already has a category for unsupported
  versions.
- **Wider fix:** D. One rule covers every versioned file in the Plan
  archive and prevents another omission.
- **Previous examples:** The table already gives 426 for an unsupported
  envelope and for an unsupported ownership version.
  Upload envelope version 3 added the catalogue index to the Plan archive
  on 2026-10-26. The index rule was added to the validation page, but the
  426 row did not change.
- **Related:**
  - [unsupported-version-message-blames-service.md](./unsupported-version-message-blames-service.md)
    asks what the 426 message tells the user. Both items change the 426
    rules of `docs/protocol/mokly-upload-validation.md`, so one change can
    carry both answers.
  - The earlier [equal-before version-guard proposal](https://github.com/mokly-ai/mokly/blob/c55ee81fdb8e61a2a5a8cde724c4dc07eb6bb4d6/plans/follow-ups/equal-before-snapshot-version-guard.md)
    illustrated a Plan refusal after a version change. #667 kept the gates for its layout change.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    the same gate and the same page. Step 6 of its receiver task keeps the
    426 version gate before the content check. Its step 9 edits the status
    line of `docs/protocol/mokly-upload-validation.md`. D here changes the
    426 row of the same page, so one change can carry both edits.
  - [cloud-version-gate-copies.md](./cloud-version-gate-copies.md): the same
    cause, a list of the version gates that leaves out one gate. There, the
    sentence on the receiver gates at `docs/protocol/mokly-format-versions.md:91`
    leaves out the marker 3 gate. Neither item waits for the other.
  - [usage-record-format-versions.md](./usage-record-format-versions.md): a weak
    link, the same gate. Its option A raised the catalogue index number that the
    cloud gate in `crates/mkc-mokly-contract/src/index.rs` reads, so a released
    CLI gets the 426 answer. Neither item waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    the same split. Its rule keeps HTTP 426 for the receiver's own version
    gates, the index gate of the Plan included. It gives HTTP 400 to every
    rejection of the content check at Complete. D here states the 426 of
    the index gate in the rejection table, so the two agree. Neither item
    waits for the other.
- **Recommendation:** D. It states the existing 426 requirement once for
  every versioned Plan file and keeps the CLI's update message.
- **Action:** fix after merge, apply D, because the row restates the 426
  rule of `docs/protocol/mokly-format-versions.md:89`. The review found the
  gap outside its change, so the fix stays in a separate branch.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/remove-review-json.md?plain=1#L187).
