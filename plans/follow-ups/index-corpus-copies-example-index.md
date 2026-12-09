# Index corpus copies the example index by hand

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the implementation review of
  `calummoore/comparison-copies-by-reference-nvrk`. Narrowed after the
  index 11 and entry detail 5 merge. Narrowed again on 2026-12-09 to its
  wider fix, from the final review of the branch
  `calummoore/json-optimisation-plan-4bg8` and its fix round on the branch
  `calummoore/smaller-json-final-review-fixes-3eob`.
- **Location:**
  - `crates/mkc-mokly-contract/fixtures/index-cases.json`: the
    `baseDocument`, and the `rawDocument` of the cases `duplicate-root-key`,
    `duplicate-nested-key` and `utf8-bom`.
  - `docs/protocol/fixtures/catalogue.json`: the example index.
  - `xtask/scripts/mokly-fixtures.mjs:113-123`, `:137-149` and `:153-161`:
    the copy of the example index, the checksum records and the `authored`
    set.
  - The readers of the base: `crates/mkc-mokly-contract/fixtures/index-corpus.mjs`,
    `crates/mkc-mokly-contract/fixtures/check-index-corpus.mjs:61`,
    `crates/mkc-mokly-contract/tests/compatibility/corpus_tests.rs:42`,
    `crates/mkc-mokly-contract/tests/compatibility/corpus/render.rs`,
    `crates/mkc-mokly-contract/tests/compatibility/corpus/model.rs` and
    `xtask/tests/cli/fixture_tests.rs:273`.
  - The rules: `docs/protocol/cloud/mokly-fixture-regeneration.md:132-148`,
    `docs/protocol/cloud/publication-review.md:98-110`, and
    `crates/mkc-mokly-contract/fixtures/README.md:117-120` and `:131-167`:
    the authored-inputs sentence and the corpus section.
- **Reason:** Since the test fix of 2026-12-09, the corpus base and its three
  raw documents equal the example index, so the copy gives no wrong count
  until the example index changes again.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Index corpus:** the hand-written cases of `index-cases.json`.
  - **Example index:** `docs/protocol/fixtures/catalogue.json`, the index 11
    example of the protocol.
  - **Raw document:** a case that holds its whole input as exact text in
    `rawDocument`, for a BOM or a repeated member.
  - **Check mode:** `cargo xtask mokly-fixtures --check`.
  - **`detailId`:** the SHA-256 of the canonical preimage of a detail file.
- **Background:**
  - The cases of the index corpus check that the cloud reader and the
    viewer's `readCatalogueIndex` give the same Changes counts.
    `cargo xtask mokly-fixtures --check` runs them.
  - Check mode regenerates the contract fixtures in temporary storage and
    fails when one byte or file name differs. The complete gate runs it.
  - The generator copies the example index byte for byte to
    `crates/mkc-mokly-contract/fixtures/catalogue.json`.
  - Each raw document is a separate full copy of the base text.
  - Each index record of a family owner or a removed entry carries the
    `detailId` of its file.
  - The corpus is schema 1. It holds one `baseDocument` and 74 cases: 71
    patch cases and three raw documents. 14 cases record expected counts.
    The patches and the count sets address records of the base.
  - `index-corpus.mjs` renders each patch case with sorted keys. Each case
    records the SHA-256 of its rendered bytes as `documentSha256`, and both
    harnesses check it before they decode. `cargo xtask mokly-fixtures` does
    not rewrite `documentSha256`. A changed byte fails the corpus check with
    "Corpus input bytes differ".
  - `moves-checksums.json` holds the SHA-256 of the whole corpus, so each
    corpus edit needs a regeneration.
  - `docs/protocol/cloud/mokly-fixture-regeneration.md:132-148` says that the
    corpus stores one base index, and that the corpus, its Node check, the
    README, the frozen source trees and the frozen viewer client are the
    only authored inputs. `docs/protocol/cloud/publication-review.md:98`
    calls it an authored corpus beside the contract fixtures. The generator
    lists `index-cases.json` in its `authored` set at
    `xtask/scripts/mokly-fixtures.mjs:153-161`, and never writes it.
  - On 2026-12-09 a test fix made the base equal to the example index as
    a JSON value. It rebuilt the three raw documents from the new canonical
    base with their one edit each: a BOM prefix, a repeated `schemaVersion`
    member, and a repeated `title` member of `product/browse/home`. It
    recomputed the `documentSha256` of the 72 changed cases. Every case kept
    its patches, its counts and its outcome.
  - Both readers that the corpus checks ignore `detailId` and other fields
    that they do not need. The lenient Rust reader `readers::index_lenient`
    calls `check_id_placement` in both modes, at
    `crates/mokly-model/src/readers.rs:67`, so it refuses a current variant
    record with a `detailId`.
- **Problem:** The corpus keeps its own hand copy of the example index in
  its base and in its three raw documents. Nothing ties that copy to the
  example. The copy drifted twice: before 2026-12-09, each of the ten ids
  that the base shared with the example differed from the example, and two
  of them belonged to current variants, which carry no id in index 11.
- **Impact if no action:** The next edit of the example index can leave the
  corpus base and its raw documents with an older shape or older ids, and
  no check fails. A reader that refuses such a record, if it joins the
  corpus check, then refuses every accepted case.
- **Root question:** How do the corpus inputs, the base and the three raw
  documents that copy it, stay equal to the example index after the
  example changes?
- **Options:**
  - **A.** Change nothing more. A person copies each change of the example
    into the base and the three raw documents, and recomputes each changed
    `documentSha256`, as the test fix of 2026-12-09 did. Cost: the copy
    drifted twice under this rule, and no check shows the drift. Effort:
    Small.
  - **B.** Keep the hand copy. Add a test in `mkc-mokly-contract` that
    compares `baseDocument` with `fixtures/catalogue.json` as JSON values,
    and each raw document with its one edit of the canonical base. Its
    failure message gives the steps of A. Cost: it is a new failing check of
    a test input, which needs the user's approval. The hand copy and the
    digest step stay. Effort: Small.
  - **C.** Build the corpus base from the example index in the fixture
    generator `xtask/scripts/mokly-fixtures.mjs`. Effort: Medium.
    - The generator also rebuilds the three raw documents from the
      canonical base with their one edit each, and recomputes each
      `documentSha256`. Without that step the raw documents keep stale
      copies of the base.
    - The cases, their patches and their counts stay authored. Keep them in
      an authored file of their own, so that the generator never edits an
      authored input, and let the generator write the corpus that both
      harnesses read.
    - Today the Rust harness loads `index-cases.json` with `include_bytes!`
      at `crates/mkc-mokly-contract/tests/compatibility/corpus_tests.rs:22-23`.
      The generator gives its path to the Node check `check-index-corpus.mjs`
      at `xtask/scripts/mokly-fixtures.mjs:216-217`. Under C both read the
      written corpus.
    - Check mode then covers the written corpus, as it covers the copy of
      `catalogue.json`.
    - The `corpusSha256` of the generator, at
      `xtask/scripts/mokly-fixtures.mjs:133-136`, hashes `index-cases.json`
      of the fixture directory. Under C it hashes the written corpus.
    - The xtask tests `fixture_check_refuses_counts_the_public_reader_disagrees_with`
      and `fixture_check_refuses_cloud_acceptance_of_viewer_invalid_input`,
      at `xtask/tests/cli/fixture_tests.rs:243-283`, edit `index-cases.json`
      in place, and `xtask/tests/cli/fixture_support.rs:59` copies that file
      into each test fixture. Under C they edit the authored cases file, or
      the written corpus, which the generator then checks.
    - Change the authored-corpus rule at
      `docs/protocol/cloud/mokly-fixture-regeneration.md:132-148` and
      `docs/protocol/cloud/publication-review.md:98`, the authored-inputs
      sentence and the corpus section of the fixtures README at
      `crates/mkc-mokly-contract/fixtures/README.md:117-120` and
      `:131-167`, and the `authored` set.
    - Cost: it changes the authored-corpus rule of two cloud protocol
      pages, and it lets the generator write one more file that check mode
      covers. Both need the user. An example edit that changes a record that
      a patch addresses can still change the counts of that case, which
      stay authored.
  - **D.** Remove `baseDocument` from the corpus. Effort: Medium.
    - Both harnesses read the base from `fixtures/catalogue.json`. The
      generator already writes that file as a byte copy of the example index
      and records it in `checksums.json`, at
      `xtask/scripts/mokly-fixtures.mjs:113-123` and `:137-149`.
    - Replace the three raw documents with text operations on the canonical
      base, such as a BOM prefix and a repeated member, in `index-corpus.mjs`
      and `crates/mkc-mokly-contract/tests/compatibility/corpus/render.rs`.
    - Raise the corpus schema number, which
      `crates/mkc-mokly-contract/tests/compatibility/corpus_tests.rs:24` and
      `crates/mkc-mokly-contract/fixtures/check-index-corpus.mjs:14` check.
      Update the fixtures README,
      `docs/protocol/cloud/mokly-fixture-regeneration.md:132-148`,
      `docs/protocol/cloud/publication-review.md:98-110`, and the readers of
      `baseDocument`: `check-index-corpus.mjs:61`, the Rust harness at
      `corpus_tests.rs:42`, the field `base_document` of the `Corpus` type at
      `crates/mkc-mokly-contract/tests/compatibility/corpus/model.rs:10`,
      which `deny_unknown_fields` guards, and the fixture test at
      `xtask/tests/cli/fixture_tests.rs:273`.
    - Cost: it changes the authored-corpus rule of two cloud protocol pages,
      so it waits for the user. Each later edit of the example fails every
      case digest until someone records the digests again. The raw
      operations need code in both harnesses. D removes more than C, but it
      must raise the corpus schema and add raw text operations to both
      harnesses.
- **Left out:**
  - C with the captured producer index `index.json` as its input. It is C
    with another input, not another approach. The example index is the
    better input: the 71 patches and the 14 count sets address its records.
    Also, `index_record_types_require_ids_exactly_at_file_owners` at
    `crates/mokly-model/src/_tests_/index_file_record_tests.rs:9` already
    checks the file owners of the example.
  - A test that parses the corpus base with the strict reader of
    `mokly-model`. It finds a moved or removed field, but not a stale id or
    other drift from the example. It is the Rust-side part of option D of
    `plans/follow-ups/test-index-edits-keep-unknown-fields.md`, which holds
    it.
  - Drop the required ids from the base. The example records would then
    fail the index 11 reader.
- **Wider fix:** C. It removes the copy of the base and of the three raw
  documents, so the corpus follows each example edit. D is the other
  structural fix, and the same reason makes it wait for the user. B is a
  detection fix.
- **Previous examples:** The copy drifted twice before the test fix of
  2026-12-09.
  - Older ids. At `origin/main` commit `41d89192c`, all ten example ids of
    index 9 and entry detail 4 differed from the preimage hashes of their
    details. They had differed since fixture commit `f93afceaa`. The
    `components/action` id began with `7734ac0c`, but the hash began with
    `010c7613` before #667 and `e98b3eda` after its marker edit. #667 added
    the marker `sameDocument: true`, which says that a view's before and
    head documents have equal bytes, to the action example without changing
    its id. The entry detail 5 merge recalculated the example ids, but the
    corpus base kept the ids of all ten records that it shares with the
    example. The eight file owners kept older ids, and the two current
    variants kept ids that the example no longer has.
  - Variant ids. On 2026-12-01, the change that writes one detail file for
    each family removed the `detailId` of each current variant from the
    index. The corpus base still gave `detailId` to the current variants
    `components/action/default` and `product/browse/home/empty`, and the
    three raw documents copied them.
- **Related:**
  - [test-index-edits-keep-unknown-fields.md](./test-index-edits-keep-unknown-fields.md):
    the same corpus. C here removes the hand copy of the base that the
    strict-reader check of its option D reads. If both apply, that check
    still guards the example records. Neither item waits for the other.
  - [fixture-authored-inputs-untested.md](./fixture-authored-inputs-untested.md):
    the same code, the `authored` set of
    `xtask/scripts/mokly-fixtures.mjs:153-161`. C and D here change which
    corpus files are authored inputs. Its option B checks the bytes of every
    authored input after a regeneration, so the change that lands second
    keeps the two in step. Neither item waits for the other.
  - [pr-39-doc-fixes-still-apply.md](./pr-39-doc-fixes-still-apply.md): the
    same paragraph. Its fix 4 edits the list of authored inputs of
    `docs/protocol/cloud/mokly-fixture-regeneration.md`, at lines 146-148,
    which C and D here rewrite. The change that lands second keeps the list
    right. Neither item waits for the other.
  - [fixture-inputs-change-during-regeneration.md](./fixture-inputs-change-during-regeneration.md):
    the same inputs. Under C here, the generator writes the corpus from the
    example index and the authored cases, so its option E must compare both
    inputs. Neither item waits for the other.
  - [fixture-outputs-written-one-by-one.md](./fixture-outputs-written-one-by-one.md):
    the same final write step of `xtask/scripts/mokly-fixtures.mjs`. C here
    adds one generated file, the corpus that both harnesses read, which its
    option C must write with the other outputs. Neither item waits for the
    other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    the same page and the same reader. Its step 7 rewrites the section
    "Reader Conformance And Cloud Checks" of
    `docs/protocol/cloud/publication-review.md`, which holds the corpus
    sentences at lines 98-110 that C and D here change. Its step 2 runs
    `readers::index_lenient` on each upload, the refusing reader that the
    **Impact** here names. The branch that lands second keeps the words of
    the first. Neither item waits for the other.
  - [release-changes-contract-fixture-bytes.md](./release-changes-contract-fixture-bytes.md):
    the same paragraph. Its option A changes the sentence "A release alone
    changes no fixture." at
    `docs/protocol/cloud/mokly-fixture-regeneration.md:143-144`, inside the
    lines 132-148 that C and D here rewrite. The change that lands second
    keeps the words of the first. Neither item waits for the other.
  - [test-copy-source-check-rule.md](./test-copy-source-check-rule.md): the same class. Its option C adds a rule to the shared `testing` skill: one test compares each test copy with its source, or a generator under a drift check writes the copy. The hand copy of the example index in the corpus is one of its cases. B here is such a test, and C here is such a generator. Neither item waits for the other.
  - [historical-fixture-ids-unchecked.md](./historical-fixture-ids-unchecked.md): the same class, fixture ids that drift from their content. That item covers the two historical files of `docs/protocol/fixtures/entry-details.json`, whose ids no test recomputes. Its option C adds a new generator and a drift check for `docs/protocol/fixtures/entry-details.json`. C here lets the existing generator `xtask/scripts/mokly-fixtures.mjs` write the cloud corpus, and that generator does not write the protocol fixture, so neither answer decides the other option. Neither item waits for the other.
  - [index-types-allow-mixed-records.md](./index-types-allow-mixed-records.md):
    a weak link, the same remedy. Its option D builds the tree records of
    the viewer tests from the example index, as C here builds the corpus
    base from it, for another copy of the example. Neither item waits for
    the other.
  - [index-reject-lists-name-moved-fields.md](./index-reject-lists-name-moved-fields.md):
    a weak link, the same reader. It changes which fields
    `readers::index_lenient` refuses, the reader of the **Impact** here.
    Neither item waits for the other.
  - [revision-slot-found-by-search.md](./revision-slot-found-by-search.md): a weak link, the same rule. Its option D writes the canonical bytes field by field, and it must keep the bytes of `canonical::detail_preimage`, which set each `detailId` that the corpus base copies from the example index. Neither item waits for the other.
  - A weak link, the same files at other lines:
    [fixture-doc-json-copies-claim.md](./fixture-doc-json-copies-claim.md)
    (`docs/protocol/cloud/mokly-fixture-regeneration.md`),
    [empty-generation-publish-unchecked.md](./empty-generation-publish-unchecked.md)
    (the contract fixtures of `crates/mkc-mokly-contract/fixtures/` and
    their generator) and
    [xtask-fixture-runtime-host-cache.md](./xtask-fixture-runtime-host-cache.md)
    (the fixture runtime of `cargo xtask mokly-fixtures`). Neither item waits
    for the other.
  - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): a weak link, the same class. On 2026-12-09 slots of this item on the branch `calummoore/smaller-json-final-review-fixes-3eob` passed the limits of the template, and the same branch cut them by moves only on the same day. Option B there puts each limit in the prompt of the item check. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): a weak link, the same class. Its **Previous examples** give this item, under its old name `stale-detail-fixture-id.md`, as a file name that named a problem that the item no longer held. Its option B adds a rule that renames such a file. Neither item waits for the other.
- **Recommendation:** C. It removes the copy at its source, keeps the corpus
  schema, and keeps the exact raw documents.
- **Action:** decide after merge, because C and D each change the authored-corpus
  rule of `docs/protocol/cloud/mokly-fixture-regeneration.md` and
  `docs/protocol/cloud/publication-review.md`, which no user decision
  covers, and each puts the corpus base under the check mode of the
  generator, a stricter gate that only the user can approve.
