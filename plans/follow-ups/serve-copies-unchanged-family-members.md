# Serve copies unchanged members of a changed family

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 10 of round 2 of the review of branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1`, with the copy
  paths of the rebuild and of the Changes publication that its check found.
- **Location:**
  - `crates/mokly-server/src/detail_publication.rs:64-78` and `:120-130`: the
    stamp branches of `RecentDetails::publish`, and `stamp`.
  - `crates/mokly-server/src/detail_encoding.rs:42-46`: the `detailId` writes
    of `EncodedDetails::encode`.
  - `crates/mokly-server/src/evidence.rs:120-176` and `:179-193`:
    `publish_family` and `write_usage` of usage completion.
  - `crates/mokly-server/src/replacement.rs:71-107`: `encode_details` of the
    rebuild.
  - `crates/mokly-server/src/changes_detail.rs:50-71` and `:187-208`: the
    share check of the Changes publication, and `rebuilt`.
  - `crates/mokly-model/src/detail_encoding.rs:184-193`: the encoder check of
    one revision for each family.
- **Reason:** The fix changes how Serve stores the family identity across its
  publication paths and the tests that read typed details, while every
  served byte stays the same.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Family:** a parent entry and its variants, or an entry without
    variants. Serve encodes one family file for each family.
  - **Snapshot:** the published state of one Serve revision, `Snapshot` at
    `crates/mokly-server/src/snapshot.rs:30-51`. Its `details` keep one typed
    `EntryDetail` for each member path, each behind an `Arc`.
  - **Usage completion:** the publication that writes the usage of a view
    whose render finished, in `crates/mokly-server/src/evidence.rs`.
  - **Recent records:** `RecentDetails` at
    `crates/mokly-server/src/detail_publication.rs:18-20`.
  - **`Arc::make_mut`:** the Rust call that changes a shared value. It copies
    the value first when another owner still holds it.
- **Background:**
  - The recent records keep up to four records for each family, one for each
    publication kind, each with the typed members and the file.
  - Usage completion and the Changes publication build the next snapshot from
    a clone of the current one, so both snapshots share each member `Arc`.
    The rebuild projects new entries, and it takes an unchanged family from
    the previous snapshot or a record. An unchanged entry stays shared only
    when no publication writes into it.
  - Serve encodes the whole family file again when any member changes. On
    2026-11-30 the user chose one file for each family, so an edit to one
    entry changes the file and the id of its family.
  - The family identity is the `detailId` and the `revision` of the file. The
    index already holds the `detailId` of each family, on the record of its
    parent. `Snapshot::detail` at `crates/mokly-server/src/snapshot.rs:69-76`
    already gives each typed detail the revision of the snapshot. Only tests
    call it, at `crates/mokly-server/tests/http/support.rs:286` and
    `crates/mokly-server/src/_tests_/reuse_oracle/sharing_tests.rs:151-152`.
  - Three production lines read a stored `detail_id`:
    - `detail_family::install` copies the parent's id into the index, at
      `crates/mokly-server/src/detail_family.rs:72`.
    - The reuse branch of `RecentDetails::publish` passes `old.detail_id` to
      `stamp`, at `crates/mokly-server/src/detail_publication.rs:70`.
    - `stamp` compares it with the id of the member, at line 122.
  - The reads in `RecentDetails::publish` and `stamp` only carry the id from
    a stored entry to a new one. C below removes them with `stamp`.
  - The Serve README at `crates/mokly-server/README.md:73-93` says that a
    shared family keeps the typed `revision` of the publication that built
    it. No response serves that value, because every served file takes the
    current revision from `RevisionFile`. The `detailId` and the bytes do not
    depend on it, because the detail identity preimage sets `revision` to
    `0`.
  - The shared encoder requires the parent's `revision` on every member, at
    `crates/mokly-model/src/detail_encoding.rs:184-193`. Usage completion and
    the rebuild build and replace each family whole, so their members always
    share one stored revision.
  - Serve keeps one in-memory `EntryDetail` for each member, which its
    producers build and the shared encoder takes.
  - A design call of 2026-11-28 says that each reader decodes a detail file
    into today's in-memory types, because the render answer, the frame
    adapters, inspection and Changes keep their inputs. It does not name the
    encoder input or the Serve store. Since the user's answer of 2026-12-05,
    it holds for the viewer's `decodeEntryDetail` only.
  - The Rust readers do not return `EntryDetail`. On 2026-12-05 the user chose
    that they keep the record table and the head of a file once. So
    `readers::detail` and `readers::detail_lenient` return one
    `DetailFileRead` for each file, at
    `crates/mokly-model/src/detail_read.rs`. It keeps the head and the record
    table once, and a caller reads the records of a view through
    `ViewRead::usage`, at `crates/mokly-model/src/detail_entry_read.rs:193`.
    Serve does not use it.
  - The copy paths:
    - Usage completion: `write_usage` changes the usage of one view, at
      `crates/mokly-server/src/evidence.rs:191`. That copies the changed
      entry once, as it must. Unless `RecentDetails::publish` takes the
      members of an earlier record whole, it stamps the new revision on every
      member, at `crates/mokly-server/src/detail_publication.rs:64-78`. The
      previous snapshot still owns the unchanged siblings, so
      `Arc::make_mut` in `stamp`, at line 125, copies their full payloads.
      The changed entry has two owners then, `next.details` and the member
      list, so the stamp copies it a second time. On a miss, the encoder then
      writes the same new `detailId` into each member, at
      `crates/mokly-server/src/detail_encoding.rs:42-46`.
    - Rebuild: `encode_details` keeps each new entry in `sources`, at
      `crates/mokly-server/src/replacement.rs:80-83`. Meanwhile the encoder
      writes the family `detailId`, or `stamp` writes the `detailId` of an
      earlier record. So `Arc::make_mut` copies every entry of each family
      that the rebuild does not take whole from the previous snapshot or a
      record. That is every family at Serve start, and each changed family on
      a rebuild. Before commit `b513abd6d`, which writes one detail file for
      each family, Serve gave each detail one owner when it encoded it.
    - Changes: when the inputs of one member change, the family-level share
      check at `crates/mokly-server/src/changes_detail.rs:50-61` fails. Then
      `rebuilt`, at lines 187-208, copies every member of the family with
      `source.clone()`. Before commit `b513abd6d`, Serve rebuilt only the
      changed entry.
  - The three share checks compare a family with a recent record in one
    walk. `RecentDetails::matching`, at
    `crates/mokly-server/src/detail_publication.rs:90-101`, takes the family
    members, their inputs and a check for one member. Its walk
    `each_member`, at lines 106-118, requires the same member count and runs
    the check on each member in order. The Changes share check, the usage
    share check at `crates/mokly-server/src/evidence.rs:135-151` and
    `same_family` at `detail_publication.rs:132-136` use it. So each check
    shares a whole record or nothing.
  - The Changes path needs one more step under every option below:
    per-member sharing in `changes_detail::apply`. A shared member keeps the
    typed revision of the publication that built it. So the encoder check of
    one revision for each family then rejects a mixed family. The encoder
    must then take the revision once, from the family.
- **Problem:** A publication that changes one member of a family also copies
  its unchanged members. Usage completion and the rebuild copy them when they
  stamp or encode the family. The Changes publication clones every member
  when the inputs of one member change.
- **Impact if no action:** Completion of one view copies the saved props,
  controls and view usage of unchanged siblings. Recent records can retain
  those copies.
- **Root question:** How can each Serve publication of a family share every
  entry that it does not change, and build each changed entry once?
- **Options:**
  - **A.** Put the large member fields behind shared references, so that a
    revision or id change copies only a small wrapper. Each wrapper still
    carries both file fields. Effort: Medium.
  - **B.** Store the revision and the `detailId` once with the family. Keep
    the member payloads by path, and supply the file fields through
    `Snapshot::detail` when a typed caller needs them. B does not say where
    the family keeps them. It needs the Changes step too. Effort: Large.
  - **C.** B, with the index and the recent records as the one home of the
    family identity. No publication writes the file identity into a stored
    entry. Effort: Medium.
    - `RecentDetails::publish` drops `stamp`. On a match, it always takes the
      entries of the record or of the previous snapshot.
    - `DetailEncoder::encode` reads the members and returns the family
      `detailId` with the file, in place of the writes at
      `crates/mokly-server/src/detail_encoding.rs:42-46`. Each record keeps
      that `detailId` beside its file, and the previous snapshot gives the
      `detailId` of its index record. `detail_family::install` takes the
      `detailId` for the index.
    - `Snapshot::detail` fills `detail_id` from the index record of the
      family parent, as it fills `revision` now. It finds the parent from the
      index record of the member path: the `variant_of` of a variant record,
      or the record itself. Only tests call `Snapshot::detail`.
    - The Changes step: `changes_detail::apply` shares each member whose
      inputs match its record entry, and it calls `rebuilt` only for the
      others. The shared encoder then takes the revision from the parent and
      stops the comparison of member revisions. The rewrite keeps
      `RecentDetails::matching` and `each_member` for the reuse of a whole
      file, and it changes only the call in `changes_detail::apply`.
    - Update the reuse section of `crates/mokly-server/README.md:61-105`. A
      stored entry keeps the empty `detail_id` of its projection, and the
      README says so, as it says for `revision` at lines 73-93.
    - Add two tests. After one view of a variant completes, its parent and its
      other variants are `Arc::ptr_eq` with the previous snapshot. After the
      Changes inputs of one member change, its siblings are `Arc::ptr_eq`
      with the record. By a read of the code, both fail today.
    - Served bytes and ids do not change, because the identity preimage sets
      `revision` to `0` and `RevisionFile` inserts the active revision.
    - Cost: the Serve tests that read a stored `detail_id` move to the index
      or to `Snapshot::detail`. At `cf50a84bd`, this search finds 21 such
      reads on 20 lines in 7 files:
      `grep -rnoP '\.detail_id\b(?!\s*\()(?!\s*=[^=])' crates/mokly-server/src/_tests_/`.
      The pattern skips the index method `detail_id()`, the `detail_ids` maps
      and one write. One of the 7 files is the helper
      `crates/mokly-server/src/_tests_/publication_support.rs`, at line 87.
      The search scans only `src/_tests_/`. On 2026-12-09, the same pattern
      finds one more stored read in the HTTP tests, at
      `crates/mokly-server/tests/http/shared_detail_tests.rs:52`, which C
      changes too. The 4 test files that mock `DetailEncoder` change too.
  - **D.** Give `mokly-model` a typed family value with its entries. The
    value holds the file identity and the head once: `detailId`, `revision`,
    identity, path, kind, schema, controls and control order. The family
    encoder, both Rust readers, and the snapshot and records of Serve use it. No
    file-level field then lives on a member, so a shared member needs no
    revision check. The Rust readers already return such a value,
    `DetailFileRead`, under the user's answer of 2026-12-05. D carries a
    family value into the family encoder and Serve. Cost: it gives the
    encoder input and the Serve store a family value, which neither the
    design call of 2026-11-28 nor that answer covers,
    so it needs the user. It changes the encoder input of `build` and Serve,
    and the typed consumers that build or read `EntryDetail`. The Changes
    publication still needs per-member sharing in `changes_detail::apply`.
    Effort: Large.
- **Left out:**
  - Per-entry files: they break the user's choice of 2026-11-30 of one file
    for each family.
  - A stop of the revision stamp alone: the `detailId` writes of the encoder
    still copy every shared member. It is half of C.
  - A write of the new `detailId` into the parent only: `Snapshot::detail`
    then gives each variant a stale `detailId`. An unchanged parent is also
    still copied.
  - One shared mutable identity cell for each family: a published snapshot is
    immutable, at `crates/mokly-server/src/snapshot.rs:30`. The cell would
    change the identity that the previous snapshot shows.
  - Taking the entries of the family out of `next.details` before the
    publication: the previous snapshot still owns the siblings. So it removes
    only the second copy of the changed entry, and C makes it unnecessary.
  - One usage publication for each family after all its views complete: it
    delays usage in the viewer, and each publication still copies the
    siblings.
- **Wider fix:** D. B and C must know the two fields that change with each
  file, `detailId` and `revision`, and keep them out of each stored entry. A
  new field of that kind brings the copies back. D puts every file-level
  field on the family value by its type. D needs the user. It can start from
  `DetailFileRead` of `crates/mokly-model/src/detail_read.rs`, the value
  that the Rust readers return.
- **Previous examples:** Commit `cb8067bb2`, #472 of 2026-11-22, removed
  avoidable copies when Serve stamped revisions on its per-entry details.
  [changes-detail-revision-copies.md](./changes-detail-revision-copies.md)
  records that earlier copy path.
- **Related:**
  - [revision-slot-found-by-search.md](./revision-slot-found-by-search.md):
    the same function, `EncodedDetails::encode`. Its option D changes how the
    encoder finds its slots, and C here changes what the encoder returns. The
    later change adapts to the earlier one. They do not conflict.
  - [changes-detail-revision-copies.md](./changes-detail-revision-copies.md):
    the earlier copy path. Its copy question of 2026-11-19 closed on
    2026-11-22, when an unchanged detail became shared. The family files
    brought copies back for the unchanged members of a changed family, and
    this item holds that work.
  - [serve-size-warning-for-reused-families.md](./serve-size-warning-for-reused-families.md):
    the same code. Its options A and B change the reuse paths, such as the
    reuse branch of `RecentDetails::publish`, where `stamp` runs. Its option
    C reports the size warning from the installed family files and replaces
    the warning callback of `EncodedDetails::encode`. One branch can carry
    both fixes, in either order.
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): the
    same function. Its recommended option D makes the timing reporter end a
    stage span with `error` unless the span records `ok`, so
    `EncodedDetails::encode` records `ok` after the encode succeeds. The fixes
    do not conflict.
  - [size-warning-subject-and-message.md](./size-warning-subject-and-message.md):
    the same function, a weak link. Its options B to E change the warning
    callback of `EncodedDetails::encode`, at
    `crates/mokly-server/src/detail_encoding.rs:32-41`. C here changes the
    `detailId` writes and the result of the same function. The change that
    lands second adapts to the first.
  - [pass-holds-head-usage-until-closing.md](./pass-holds-head-usage-until-closing.md):
    a part of the same fix, a weak link. Its option D makes
    `DetailView.usage` an `Arc<CatalogueUsage>`, which is one case of option A
    here. Neither item waits for the other.
  - [detail-view-match-copies.md](./detail-view-match-copies.md): the same
    function, `write_usage` at `crates/mokly-server/src/evidence.rs:179-193`,
    a weak link. Its fix of the detail view match is independent of the copy
    here. Neither item waits for the other.
  - [component-variants-copy-family-controls.md](./component-variants-copy-family-controls.md):
    the same function, the encoder `family` of
    `crates/mokly-model/src/detail_encoding.rs`, a weak link. Its fix changes
    how a component variant holds the family's control fields, and D here keeps the head, with the schema, the controls and the control
    order, once on a family value. The change that lands second adapts.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Its
    entry of 2026-12-08 also plans fixes of the **Problem** and of option C
    here. Neither item waits for the other.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): a weak link, the same class. On 2026-12-09 slots of this item on the branch `calummoore/smaller-json-final-review-fixes-3eob` passed the limits of the template, and the same branch cut them by moves only on that day. Option B there puts each limit in the prompt of the item check. Neither item waits for the other.
- **Recommendation:** C. It shares every unchanged entry on the usage,
  rebuild and Changes paths. It changes no stored type, and it adds no second
  home of the family `detailId` beside the index. D best protects the
  codebase, but it needs the user.
- **Action:** fix after merge, apply C, because it changes how Serve stores
  the family identity across its publication paths and the tests that read
  typed details.
