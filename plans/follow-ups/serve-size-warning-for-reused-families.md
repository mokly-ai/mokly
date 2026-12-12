# Serve drops size warnings for reused families

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 3 of round 1 of the review of branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1`, with the doc
  comment of `Documents::report` that the check of finding 14 of round 2
  found.
- **Location:**
  - `crates/mokly-server/src/detail_encoding.rs:32-34`: the only Serve
    producer of the warning, in `EncodedDetails::encode`.
  - `crates/mokly-server/src/detail_publication.rs:64-73`: the reuse branch
    of `RecentDetails::publish`.
  - `crates/mokly-server/src/changes_detail.rs:55-68` and
    `crates/mokly-server/src/evidence.rs:220-239`: the record shortcuts of
    the Changes publication and of usage completion.
  - `crates/mokly-cli/src/serve_warnings.rs:75-88`: `begin`, which clears the
    seen set after a successful attempt.
  - `crates/mokly-server/src/backend.rs:53`: the doc comment of
    `Documents::report`, which starts at line 59.
  - `docs/protocol/mokly-build-warnings.md:87-88` and
    `crates/mokly-server/family-files.md:45-46`: the text that names the encoder as
    the Serve producer.
- **Reason:** The defect needs a family file above 32 MiB, which is rare, and
  the fix moves the Serve report across every publication path.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Family file:** the detail file of a parent entry and all its variants,
    at `mokly-viewer/entries/{parent path}.json`.
  - **`detail-size` warning:** the build warning for a family file above
    32 MiB, half of the 64 MiB file ceiling. Its subject names the parent
    entry.
  - **Attempt:** one Serve preparation, which startup, a rebuild, manual `r`
    or a reconfiguration starts. Serve reports the warnings of the current
    attempt only.
  - **`RevisionFile`:** the stored payload of a Serve JSON file, at
    `crates/mokly-server/src/revision_file.rs`. It keeps the bytes before and
    after the top-level `revision`, and each response inserts the current
    revision.
- **Background:**
  - `docs/protocol/mokly-catalogue-serialization.md:117-118` says that
    `build`, `publish` and Serve warn when a family file passes half of the
    ceiling. Line 121 says that Serve warns and still delivers the file.
  - `docs/protocol/mokly-build-warnings.md:153-155` says that a successful
    attempt prints its collected warnings once, sorted and deduplicated,
    immediately before its `Catalogue ready` line. Lines 169-170 say that the
    next attempt after a successful repair starts with an empty seen set.
    `docs/protocol/mokly-terminal-output.md:123-125` also says that Serve
    reports each state's build warnings immediately before `Catalogue ready`.
  - `docs/protocol/mokly-shell-delivery.md:145-146` requires that a family
    whose content does not change keeps the `detailId` and the bytes of its
    file. The family files page of the Serve README says at `crates/mokly-server/family-files.md:7-17` that
    Serve decides this before it encodes a file.
  - Three places share a family file with no encode:
    - The reuse branch of `RecentDetails::publish`, at
      `crates/mokly-server/src/detail_publication.rs:64-73`. Rebuild, usage
      completion and Changes all call it.
    - The record shortcut of the Changes publication, at
      `crates/mokly-server/src/changes_detail.rs:55-68`.
    - The record shortcut of usage completion, at
      `crates/mokly-server/src/evidence.rs:220-239`.
  - The warning comes only from the callback of one encode call. The shared
    encoder calls the callback with the parent's `DetailEntry` when the
    encoded bytes pass `FILE_LIMIT / 2`, at
    `crates/mokly-model/src/detail_encoding.rs:103-105`.
    `EncodedDetails::encode` builds the warning record with
    `detail_warnings::detail_size` and passes it to `Documents::report`, at
    `crates/mokly-server/src/detail_encoding.rs:32-34`.
  - `ServeWarnings::begin` clears the seen set at
    `crates/mokly-cli/src/serve_warnings.rs:79-81`, unless the previous
    attempt failed. `take_new` removes a repeat within one attempt, at
    `:171-176`.
  - The doc comment of `Documents::report` at
    `crates/mokly-server/src/backend.rs:53` says "Deliver a background
    render's warnings to the attempt that owns this backend." The family
    encoder also sends the `detail-size` warning through it. The Serve README
    says so at `crates/mokly-server/family-files.md:45-46`.
  - The `build` producer is `Writes::file`, which sends the warning at
    `crates/mokly-static/src/detail_files.rs:186-188`. `identity::finalize`
    reaches it through `detail_files::write`, at
    `crates/mokly-static/src/identity.rs:36`. `Writes::file` does not encode.
    `Encodings::run`, at `crates/mokly-static/src/detail_files.rs:98-117`,
    encodes every family in each build and stores the warning that the
    encoder callback builds. So `build` has no reuse gap.
  - `detail_warnings::detail_size`, at
    `crates/mokly-catalogue/src/detail_warnings.rs:14-26`, builds the record
    from the parent's `DetailEntry`. The record has the code `detail-size`
    and the message `DETAIL_SIZE_MESSAGE` of lines 9-10. Its subject follows
    the kind of the parent: `component "{parent path}"` for a component
    family, and `entry "{parent path}"` for every other family. The section
    "Family File Size" of `docs/protocol/mokly-catalogue-serialization.md`
    states that subject and that message, at lines 128-138.
  - The test
    `reports_entry_and_component_subjects_for_large_screen_and_component_families`,
    at `crates/mokly-server/src/_tests_/detail_encoding_tests.rs:14`, checks
    the Serve record through `EncodedDetails::encode`. It has two cases, which
    report through one `Documents` mock:
    - The screen case encodes the fixture screen family `product/browse/home`
      with a 32 MiB description on its variant `product/browse/home/empty`.
    - The component case encodes the component family `components/action`
      with a 32 MiB description on its variant `components/action/default`.
    - The test asserts both reports in this order. The first has the subject
      `entry "product/browse/home"`, and the second has the subject
      `component "components/action"`. Each has the message
      `DETAIL_SIZE_MESSAGE` and the `failed` flag `false`.
  - The test
    `reports_the_parent_component_when_writing_a_family_with_a_large_variant`,
    at `crates/mokly-static/src/_tests_/detail_files_size_tests.rs:16`, checks
    the `build` record. It runs `identity::finalize` on the fixture index
    `docs/protocol/fixtures/catalogue.json`. It gives the variant
    `components/action/default` a 32 MiB description. It asserts the warning
    of the component case of the Serve test, with the subject
    `component "components/action"`.
- **Problem:** After a successful attempt, an unrelated edit starts a new
  attempt with an empty seen set. That attempt reuses an unchanged family
  above 32 MiB with no encode, so it publishes the same bytes with no
  warning. A manual `r` with no change shows the same gap: the preparation
  warnings print again, and the size warning does not.
- **Impact if no action:** A successful rebuild seems to clear the warning,
  while the file keeps its size. The warning returns only when the family
  changes enough to need an encode.
- **Root question:** How can each Serve attempt report every family file
  above 32 MiB, while it keeps file reuse?
- **Options:**
  - **A.** Check the byte count of the reused file on the rebuild reuse path,
    and report it through the new attempt. Cost: it covers only the rebuild
    branch. The Changes evidence file of a family adds reasons, `before`
    values and view states to the same members, at
    `crates/mokly-server/src/changes_detail.rs:197-217`. So it can pass
    32 MiB while the rebuild file does not, and a later attempt reuses that
    record with no report. Effort: Small.
  - **B.** Store the size diagnostic with each reusable record, and replay it
    when a later attempt takes that record. Cost: it must replay at each of
    the three reuse places. A replay from the installed files has the
    coverage of C. It then keeps a stored flag in place of a measure.
    Effort: Small.
  - **C.** Report from the family files that each publication installs.
    Measure the exact delivered size of each file from its `RevisionFile`
    slices and the active revision. Share the 32 MiB rule of `mokly-model`, so
    that `build` and Serve keep one rule. Effort: Medium.
    - `RevisionFile` keeps its `before` and `after` slices private and has no
      size method, at `crates/mokly-server/src/revision_file.rs:14-17` and
      `:20-55`. Add a method that gives the length of the two slices and the
      digits of a revision.
    - No shared function holds the 32 MiB rule today. The encoder compares
      with `FILE_LIMIT / 2` inline, at
      `crates/mokly-model/src/detail_encoding.rs:103`, and `FILE_LIMIT` is at
      `crates/mokly-model/src/output/validation.rs:9`. Add one public function
      in `mokly-model` for the rule, and let the encoder and this report call
      it.
    - Each publication installs its family files in its next snapshot: the
      rebuild at `crates/mokly-server/src/replacement.rs:105`, usage
      completion at `crates/mokly-server/src/evidence.rs:259`, and the Changes
      publication at `crates/mokly-server/src/changes_detail.rs:93`.
    - Every snapshot then becomes public through `Delivery::new`, at
      `crates/mokly-server/src/publication.rs:50-55`. `SharedPublication::new`
      calls it for the first snapshot, at line 185, and `State::publish` for
      each later one, at line 160. A report at that boundary reads every
      installed family file, so a new publication kind needs no new call.
    - The report reaches the attempt through `Documents::report` of the
      documents of the snapshot's generation. The rebuild passes the same
      documents to the encoder as `documents`, and usage completion and
      Changes pass them as `next.generation.documents`.
    - The new report replaces the callback of `EncodedDetails::encode`.
    - Update the producer sentence at
      `docs/protocol/mokly-build-warnings.md:87-88`, the Serve README at
      `crates/mokly-server/family-files.md:45-46`, and the doc comment of
      `Documents::report`. Each then names the producers that it has.
    - Move the Serve test of **Background**, with its screen case and its
      component case, to the new report. Add a reuse case:
      an attempt that reuses the large family prints the warning again.
    - Build the record with `detail_warnings::detail_size` from the
      parent's `DetailEntry` of each installed family, as the encoder
      callback does today. It keeps the subject and the message of the
      record.
- **Left out:**
  - A new encode of an unchanged family: it breaks the reuse rule, and A and
    C measure the same bytes with no encode.
  - A process-wide warning set: it hides the warning in later attempts, so it
    fails the goal.
  - A report on the HTTP delivery of the file: it comes after
    `Catalogue ready`, and only for the families that a reader opens.
  - A contract change, "Serve warns only when it encodes a family file": it
    fails the goal. The latest attempt then hides a size that still applies.
  - A change in the shared encoder of `mokly-model`: a reuse does not call
    the encoder, so a change there cannot report a reused file.
  - A read of the installed state by the CLI warning scope at readiness: it
    is C for the first publication of each attempt only.
- **Wider fix:** C. It reads the installed state, so a new reuse path or a
  new publication kind keeps the warning with no change.
- **Previous examples:**
  [serve-pass-rereads-unchanged-pages.md](./serve-pass-rereads-unchanged-pages.md)
  records the same rule for unchanged pages and documents. Each attempt after
  a successful one clears the set of printed warnings, so a plain skip of a
  read changes the printed output.
- **Related:**
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): the
    same function, `EncodedDetails::encode`. Its recommended option D makes
    the timing reporter end a stage span with `error` unless the span records
    `ok`, so that function records `ok` after the encode succeeds, and C here
    moves the warning callback out of it. The fixes do not conflict.
  - [input-failures-discard-warnings.md](./input-failures-discard-warnings.md):
    the same warning in `build`, with another cause. There the strict exit of
    preparation and the two printed batches hide or split the warning. No
    code is shared. If C here puts the 32 MiB rule in `mokly-model`, the
    `build` producer uses the same rule.
  - [serve-copies-unchanged-family-members.md](./serve-copies-unchanged-family-members.md):
    the same code. Its fix changes the reuse branch of
    `RecentDetails::publish` and what `EncodedDetails::encode` returns. One
    branch can carry both fixes, in either order.
  - [revision-slot-found-by-search.md](./revision-slot-found-by-search.md):
    the same code. Under its option C, Serve bytes hold no revision digits.
    Until C here lands, the size check of the encoder must then add the
    digits of the revision. C here measures the slices and the active
    revision, so it needs no change.
  - [serve-pass-rereads-unchanged-pages.md](./serve-pass-rereads-unchanged-pages.md):
    the same rule. Each attempt after a successful one clears the set of
    printed warnings, at `crates/mokly-cli/src/serve_warnings.rs:79-81`, so
    skipped work must report its warnings again. Its option B keeps the
    warnings of a skipped read and prints them with no read, as B here
    replays the warning of a reused record. The two B options can share one
    store of kept warnings.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md):
    the same class, another producer. There the static writer of `build` and
    `publish` drops the warning of a family above the 64 MiB ceiling. Its
    options A and B keep the `detail-size` warning that
    `docs/protocol/mokly-catalogue-serialization.md:117-118` requires. Its
    option C drops the warning in `build` and `publish` only for a family
    above the ceiling, and Serve still warns, so this item keeps its warning
    under each option there. The two C options change the same code: C here
    replaces the inline `FILE_LIMIT / 2` check of `family` at
    `crates/mokly-model/src/detail_encoding.rs:103` with one shared rule
    function, and C there reorders the warning and the ceiling check at
    lines 103-108. Under both, the shared rule gives a build family above the
    ceiling no warning, and Serve still warns. The change that lands second
    keeps the rule of the first. Neither item waits for the other.
  - [changes-detail-revision-copies.md](./changes-detail-revision-copies.md):
    the same function, a weak link. Its option I adds a ready record form to
    `RecentDetails::publish`, a new path that installs a family file with no
    encode. A and B here must then cover that path too. C here reads the
    installed files, so it needs no change.
  - [serve-warning-form-written-by-hand.md](./serve-warning-form-written-by-hand.md):
    a weak link, the same output. Its option A changes
    `build_output::warnings`, which prints the Serve warnings of an attempt,
    this one included, at `crates/mokly-cli/src/serve_warnings.rs:121`. The
    report of C here feeds the same printed list. Neither item waits for the
    other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): a previous
    example there. That item names this item as one that a status line
    linked while it had no **Done when**, and it asks for upkeep rules that
    catch such a gap. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    the same status line. `docs/protocol/mokly-catalogue-serialization.md:3`
    names this item and that one, and each removes only its own clause.
    Neither item waits for the other.
  - [rust-test-only-items.md](./rust-test-only-items.md) and
    [mokly-production-expect-rule.md](./mokly-production-expect-rule.md):
    weak links, the same code. C here adds a size method to the
    `impl RevisionFile` block of `crates/mokly-server/src/revision_file.rs`.
    Option A of the first moves the test-only `bytes_at` out of that block,
    and the second decides the rule for the `expect` of `RevisionFile::new`
    at lines 21-22. Neither item waits for the other.
  - [warning-subject-type-picked-by-hand.md](./warning-subject-type-picked-by-hand.md):
    the same function. Its option D replaces the own match of
    `detail_warnings::detail_size` with a shared constructor. C here calls
    `detail_size`, and the two tests of **Background** assert its subject.
    Under D the subject stays the same, so the tests keep their assertions.
    Its options E and F change the two subject variants, so the lines of
    these tests that build the expected subjects change, with the same
    values. Neither item waits for the other.
  - [canonical-json-builds-a-value-tree.md](./canonical-json-builds-a-value-tree.md):
    a weak link, the same code. It cites the Serve encoder,
    `EncodedDetails::encode` at
    `crates/mokly-server/src/detail_encoding.rs:24-48`, whose warning
    callback C here moves out. Neither item waits for the other.
  - [guides-cannot-link-protocol-rules.md](./guides-cannot-link-protocol-rules.md):
    a weak link, the same pages. Its options B and E publish
    `docs/protocol/mokly-catalogue-serialization.md` and
    `docs/protocol/mokly-build-warnings.md` on the site. **Done when** here
    narrows the status lines of these two pages. The costs of B and E there
    count the follow-up items that these status lines link, this item
    included. Neither item waits for the other.
- **Recommendation:** C. It covers all three reuse places without knowing
  them, while A covers only the rebuild branch and B must replay at each
  place.
- **Action:** fix after merge, apply C, because the defect needs a rare large
  family, and the fix moves reporting across the Serve publication paths.
- **Done when:** each Serve attempt reports the `detail-size` warning of every
  family file above 32 MiB, also a reused one, and the status lines of
  `docs/protocol/mokly-catalogue-serialization.md` and
  `docs/protocol/mokly-build-warnings.md` no longer name the reused family.
