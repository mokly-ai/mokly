# Writers search their own output for slots

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 15 of round 2 of the review of branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1`: the wider fix D
  that its final call split off. The fix round of that branch applied option
  A in commit `412ab3ff5`.
- **Location:**
  - `crates/mokly-server/src/revision_file.rs:20-24` and `:58-97`:
    `RevisionFile::new`, its `expect`, and the `revision_range` scan.
  - `crates/mokly-server/src/snapshot.rs:180`,
    `crates/mokly-server/src/evidence.rs:98` and
    `crates/mokly-server/src/changes.rs:208`: the three index sites that call
    `RevisionFile::new`.
  - `crates/mokly-model/src/detail_slot.rs:21-40`: the parse that finds the
    `detailId` and `revision` slots of a family file.
  - `crates/mokly-model/src/detail_encoding.rs:131-149`: `encode`, with the
    slot parse at line 134 and the revision splice at lines 137-143.
  - `crates/mokly-model/src/canonical.rs:43-58`: the canonical writer. Its
    key order is in `compare_utf16` at `:16-19` and in `Sorted` at `:60-86`.
    Lines 2-4 say that serde_json spells each number.
- **Reason:** D changes the canonical writer that sets every detail id and
  the Serve index writer, outside the files of the applied fix.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **`RevisionFile`:** the stored payload of a Serve JSON file, at
    `crates/mokly-server/src/revision_file.rs`. It keeps the bytes before and
    after the top-level `revision` number, and each response inserts the
    current revision between them.
  - **Slot:** the byte range of one top-level value in canonical JSON that a
    writer fills after it writes the text, such as `detailId` or `revision`.
  - **Canonical JSON:** the compact JSON with sorted keys that
    `crates/mokly-model/src/canonical.rs` writes for every published file.
  - **Family file:** the detail file of a current family, a parent entry and
    its variants, at `mokly-viewer/entries/{parent path}.json`.
  - **Family encoder:** `detail_encoding::family` at
    `crates/mokly-model/src/detail_encoding.rs:83`, which writes the canonical
    bytes of one family file through `encode` at line 131.
- **Background:**
  - Serve serves the index and each current family file with the revision of
    the current publication. It stores each one as a `RevisionFile`, so one
    stored payload serves each later publication with its own revision.
  - The family encoder writes the canonical preimage with a zero `detailId`
    and revision `0`, at `crates/mokly-model/src/canonical.rs:88-110`. It
    hashes the preimage for the `detailId`. It then parses the whole text
    again with `serde_json` to find the two slots, at
    `crates/mokly-model/src/detail_slot.rs:21-40`.
  - On 2026-12-02 commit `412ab3ff5` applied the direct fix of a review
    finding. The encoder returns the final revision range with the bytes, at
    `crates/mokly-model/src/detail_encoding.rs:42-43` and `:144-148`.
    `EncodedDetails::encode` builds the `RevisionFile` from that range with
    `RevisionFile::with_revision_range`, at
    `crates/mokly-server/src/detail_encoding.rs:47-53`. So Serve no longer
    scans a new family file a second time.
  - Two searches stay:
    - The Serve index writer encodes the index at
      `crates/mokly-server/src/snapshot.rs:255-257`. Each of its three sites
      then calls `RevisionFile::new`, which scans the bytes for the top-level
      `"revision":`, at `crates/mokly-server/src/revision_file.rs:58-97`.
      Canonical JSON sorts the keys, so `components`, `documents`, `pages`
      and `removedEntries` come before `revision`. The scan reads all of them
      in each publication. Only `schemaVersion`, `screens`, `tree` and
      `useCases` sort after `revision`. Since 2026-12-09 the index has no
      top-level `treeOrder`.
    - The family encoder still finds its slots with the full parse after it
      writes.
  - `RevisionFile::new` expects a numeric revision, at
    `crates/mokly-server/src/revision_file.rs:21-22`, with the message "Serve
    indexes always encode a numeric revision".
  - The encoder also splices the encode-time revision into the bytes, at
    `crates/mokly-model/src/detail_encoding.rs:137-143`.
    `RevisionFile::with_revision_range` cuts those digits out again, at
    `crates/mokly-server/src/revision_file.rs:26-31`. Static output uses
    revision `0`, at `crates/mokly-static/src/assembly.rs:154` and
    `crates/mokly-model/src/projection_details.rs:98`, and the splice skips
    `0`. So in production only Serve runs the splice, for digits that Serve
    never sends. The Serve encoder before commit `b513abd6d`, which writes one
    detail file for each family, wrote only the id.
  - A search for the first `"revision":` cannot replace the scan, because it
    can match a nested key. The test at
    `crates/mokly-server/src/_tests_/revision_file_tests.rs:11` pins that
    case.
  - The wire format cannot move the revision. The shell checks the top-level
    `revision` of each current family file first, under
    `docs/protocol/mokly-shell-fences.md:32-36`. Canonical JSON sorts every
    key, under `docs/protocol/mokly-catalogue-serialization.md:7-9`.
- **Problem:** The Serve index writer scans each encoded index for its
  revision, and the family encoder parses each written file again to find its
  slots. The encoder also splices revision digits into Serve bytes that
  `RevisionFile` cuts out again.
- **Impact if no action:** Each Serve publication pays for a byte pass over
  the index fields before `revision`, and each new family file pays for a
  second parse. A new revisioned file or a changed key order needs a new
  search.
- **Root question:** How does each Serve file with a revision get the
  position of its slots without a search of its own new bytes?
- **Options:**
  - **A.** Applied on 2026-12-02 in `412ab3ff5`: return the final revision
    range with the encoded family bytes, and build `RevisionFile` from it.
    Effort: Small.
  - **B.** Give canonical encoding one revision-splitting API for the
    catalogue index and the family files, and move the index writer to it.
    Cost: B does not say how the API finds the range. With the parse or the
    scan of today, it still searches each file after writing. Effort: Medium.
  - **C.** Leave the revision out of the Serve bytes. For
    `FamilyOutput::Serve`, the encoder fills only `detailId`, keeps the `0`
    of the preimage, and returns that one-byte slot. Serve splits the bytes
    at the slot, so `RevisionFile` stays the only writer of a Serve revision,
    as before commit `b513abd6d`. Build keeps the splice. Static output never
    runs it, but the round-trip test at
    `crates/mokly-model/tests/detail_files/round_trip_tests.rs:31` encodes revision 17 and
    reads it back. Cost: `EncodedDetail.bytes` then means a final file in
    `build` and a file without its revision in Serve. The 32 MiB check of
    Serve, at `crates/mokly-model/src/detail_encoding.rs:106-108`, must add the digits of the revision to stay exact. C removes no
    search. Effort: Small.
  - **D.** Record the slots while writing. Give `canonical` a writer that
    emits the top-level object field by field, in the same UTF-16 key order.
    It returns the byte range of each named value. The family encoder takes
    the `detailId` and `revision` ranges from it, and returns the final
    revision range, as A does. `detail_slot.rs` and its full parse go. The
    Serve index writer at `crates/mokly-server/src/snapshot.rs:255-257` uses
    the same call for its three `RevisionFile` sites, so `revision_range` and
    the `expect` of `RevisionFile::new` go too. Effort: Medium.
    - The writer sorts the top-level keys with `compare_utf16`, at
      `crates/mokly-model/src/canonical.rs:16-19`. It writes each value with
      the `Sorted` serializer of `:60-86`, which sorts the nested keys in the
      same way.
    - It keeps the number spelling of serde_json. Lines 2-4 of the same file
      say that this spelling sets the canonical bytes, and that an upgrade of
      serde_json can change it.
    - Cost: this writer sets every detail id, so its bytes must stay
      identical. Two checks hold literal ids and catch a drift: the Serve
      snapshot test under
      `crates/mokly-server/src/_tests_/publication_sequence/snapshots/`, and
      the contract fixtures under `crates/mkc-mokly-contract/fixtures/`,
      which `cargo xtask mokly-fixtures --check` compares.
    - D keeps the splice, and C can go in the same branch.
- **Left out:**
  - A search for the first `"revision":`: it can match a nested key, which
    breaks the rule that only the top-level revision changes.
  - A faster search, such as `memchr`, or a search from the end: each still
    locates the revision a second time. A search from the end also depends on
    which top-level fields sort after `revision`.
  - A new wire format: the fence order and the sorted keys fix the place of
    `revision`.
  - A split that waits for the first request: it fails the goal, because it
    still searches the new bytes, only later. It also adds lazy state. For a
    family file, A already gives the range with no search.
  - Change nothing: it fails the goal. The cost that it keeps is small. It is
    one byte pass over the index fields before `revision` for each
    publication, and one parse for each new family file.
- **Wider fix:** D. It records each slot while it writes, so a new slot, a
  new revisioned file or a changed key order needs no new search.
- **Previous examples:** The Serve encoder of #305, commit `f0c572b49`, added
  the slot parse in `crates/mokly-server/src/detail_slot.rs`. The parse later
  moved to `crates/mokly-model/src/detail_slot.rs`.
  [bundle-response-single-encoding.md](./bundle-response-single-encoding.md)
  records the same class in the sidecar: repeated work over bytes already
  made for delivery.
- **Related:**
  - [serve-copies-unchanged-family-members.md](./serve-copies-unchanged-family-members.md):
    the same function, `EncodedDetails::encode`. Its option C makes the
    encoder return the family `detailId`, and D here changes how the encoder
    finds its slots. The later change adapts to the earlier one.
  - [mokly-production-expect-rule.md](./mokly-production-expect-rule.md): that
    item names the `expect` of `RevisionFile::new`. D here removes it with
    `revision_range`, as option B of that item asks for a type that always
    holds the revision.
  - [serve-size-warning-for-reused-families.md](./serve-size-warning-for-reused-families.md):
    the same code. Its option C measures the delivered size from the
    `RevisionFile` slices and the active revision. Under C here, the size
    check of the encoder must add the digits of the revision until that fix
    lands.
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): the
    same function. Its recommended option D makes the timing reporter end a
    stage span with `error` unless the span records `ok`, so
    `EncodedDetails::encode` records `ok` after the encode succeeds. The fixes
    do not conflict.
  - [size-warning-subject-and-message.md](./size-warning-subject-and-message.md):
    the same function, `EncodedDetails::encode`, and the size checks of the
    `family` call, a weak link. Under C here, a Serve file holds `0` in place
    of its revision. So each size check of `family` must add the digits of
    the revision: the 32 MiB warning, and the 64 MiB signal that its option E
    adds. Its options C and E also change the warning callback of the same
    check. The options do not conflict, and the change that lands second
    adapts.
  - [changes-detail-revision-copies.md](./changes-detail-revision-copies.md):
    the same code, the index encode of `changes::project` at
    `crates/mokly-server/src/changes.rs:206-209`, one of the three sites that
    D here moves to the new writer. That item measured the index encoding as
    one of the two timed parts of `project`: 10.162 ms on 2026-11-21. Its
    option E aims at it. The change that lands second adapts.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
  - [component-variants-copy-family-controls.md](./component-variants-copy-family-controls.md): a weak link, the same function, `detail` in `crates/mokly-model/src/projection_details.rs`. This item cites the revision that `detail` sets at line 98, and options C and D of that item change the fields that it writes at lines 124-133. Neither item waits for the other.
  - [rust-test-only-items.md](./rust-test-only-items.md): a weak link, the
    same file. Its line 33 names the test-only `bytes_at` at
    `crates/mokly-server/src/revision_file.rs:42`, and D here changes
    `RevisionFile` in that file. Neither item waits for the other.
  - [removed-component-unproven-empty-lists.md](./removed-component-unproven-empty-lists.md):
    a weak link, the same file at other lines. It cites
    `crates/mokly-model/src/detail_encoding.rs:113-127` and `:164-178`, and
    D here changes the family encoder of that file. Neither item waits for
    the other.
  - [index-corpus-copies-example-index.md](./index-corpus-copies-example-index.md):
    a weak link, the same rule. Its corpus base copies the `detailId` values
    of the example index, which `detail_preimage` sets, and D here must keep
    those bytes. Neither item waits for the other.
  - [historical-fixture-ids-unchecked.md](./historical-fixture-ids-unchecked.md):
    the same rule. Its option A recomputes `canonical::detail_id` of each
    file of `docs/protocol/fixtures/entry-details.json`, a third check that
    catches an id drift beside the two that the cost of D here names.
    Neither item waits for the other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md):
    the same code. It cites the 32 MiB warning and the 64 MiB ceiling check
    of `family` at `crates/mokly-model/src/detail_encoding.rs:106-111`, and
    its recommended option C reorders them. Option C here must add the
    digits of the revision to the same 32 MiB check. The change that lands
    second adapts. Neither item waits for the other.
  - [static-error-codes-default-by-catch-all.md](./static-error-codes-default-by-catch-all.md):
    a weak link, the same file at other lines. It cites the
    `EncodeError::TooLarge` return at
    `crates/mokly-model/src/detail_encoding.rs:109-111`, and D here changes
    the family encoder of that file. Neither item waits for the other.
  - [rust-full-field-pattern-rule.md](./rust-full-field-pattern-rule.md): a
    weak link, the same file at other lines. It cites the `Workspace`
    pattern of the detail encoder, at
    `crates/mokly-model/src/detail_encoding.rs:262-268` on 2026-12-09, and D
    here changes the family encoder of that file. Neither item waits for the
    other.
  - [canonical-json-builds-a-value-tree.md](./canonical-json-builds-a-value-tree.md): the same code and an overlapping fix. That item removes the value tree of the same canonical writer, `crates/mokly-model/src/canonical.rs:43-58` and `:88-110`, which the family encoder at `crates/mokly-model/src/detail_encoding.rs:131-149` calls, and D here writes the canonical bytes field by field. Either change must keep the canonical bytes and the detail ids. Do them together or in order. Neither item waits for the other.
- **Recommendation:** D. It removes both searches and the slot parse, and
  each later revisioned file gets its slots from the writer. C removes the
  splice at a small cost, and it can join D.
- **Action:** fix after merge, apply D, because D changes the canonical
  writer and the Serve index writer, outside the files of the applied fix.
