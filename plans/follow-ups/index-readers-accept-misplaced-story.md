# Index readers accept a misplaced `story` field

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 7. Its option B also holds option C of finding 8 of the same
  round, a removed record shape that cannot carry `story`.
- **Location:**
  - `crates/mokly-model/src/public_decode/records.rs:35-42`, `:116-130`,
    `:142-155`, and `:168-182`, the reject lists of the screen, page,
    document, and use-case decoders.
  - `crates/mokly-model/src/removed_validation.rs:38`, the check of a removed
    component record.
  - `crates/mokly-model/src/public_visual.rs:142`, the `story` field of
    `CatalogueComponentFields`, which both the current `CatalogueComponent`
    and the removed `RemovedCatalogueComponent` hold.
  - `crates/mokly-compare/src/projection_removed.rs:34`, where the projection
    of removed records clears `story`.
  - `packages/viewer/src/shell/selection.ts:195`, where the route reveal reads
    `story` on any record.
  - `crates/mokly-model/src/_tests_/reader_union_tests.rs:9`, the reader test
    `index_modes_reject_fields_from_other_record_variants`, and
    `crates/mokly-model/src/read_contract.rs:7`, `ContractViolation`.
- **Reason:** Only an index that no Mokly producer writes holds a misplaced
  `story`, so a rejection that a later branch adds to the readers costs the
  same as one added now.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Strict reader:** `readers::index` in `crates/mokly-model/src/readers.rs`.
    It rejects every unknown field.
  - **Lenient reader:** `readers::index_lenient` in the same file. A receiver
    of uploads runs it. It ignores unknown fields, but it rejects a field
    that belongs to another record kind.
  - **Reject list:** The fields that a record decoder of
    `crates/mokly-model/src/public_decode/records.rs` rejects, because they
    belong to another kind.
  - **Removed record:** The historical record of an entry that Changes
    reports as removed, in `removedEntries` of the catalogue index.
- **Background:**
  - The section "The Story Field" of `docs/protocol/mokly-storybook-links.md`
    says that each component entry of a stories file carries `story`. No
    other entry carries it, and no removed record carries it.
  - The section "Versions" of `docs/protocol/mokly-catalogue-serialization.md`
    gives the lenient rule. A receiver ignores any field that the version
    does not define. A field that contradicts its own record's kind stays
    invalid.
  - A receiver publishes the stored bytes of an upload, and the viewer reads
    those bytes. So a reader that drops a field does not protect the viewer.
  - Track G added `story` to `CatalogueComponent` on 2026-11-28. The reject
    lists of the other kinds do not name `story`. So the strict reader
    rejects it there as an unknown field, and the lenient reader drops it
    without an error.
  - A removed component record has its own type, `RemovedCatalogueComponent`
    in `crates/mokly-model/src/public_removed.rs:28`. It holds the same
    `CatalogueComponentFields` as a current component, `story` included. Its
    decoder reads them with the same `component` function, at
    `records.rs:201-205`, and `removed_validation.rs` does not check `story`.
    So both readers accept and keep `story` on a removed component.
  - Before track G, the strict reader rejected `story` everywhere as an
    unknown field. So only the lenient half of each rejection is new against
    the base branch.
  - The viewer reads `story` on any record that a route resolves. At
    `selection.ts:172` it passes the record to `searchRow`, which reads
    `story.name`. So a misplaced `story` can steer the search reveal of a
    route, and a `name` that is not a string makes `rowMatchesQuery` throw.
  - The projection of removed records sets `story` to `None`. On 2026-11-28
    the branch added a test of that clear to
    `crates/mokly-compare/src/_tests_/projection/removed_tests.rs`.
  - Mokly Cloud does not run the lenient reader yet.
    `plans/follow-ups/receiver-read-model-validation.md` adds it.
  - The test `index_modes_reject_fields_from_other_record_variants` checks
    the reject lists of both readers. A rejected `story` on a removed record
    needs a new `ContractViolation` variant in `read_contract.rs`.
  - The always-on rules of the shared skills say: do not add a new build
    error, rejection, gate, lint, or stricter validation without asking the
    user.
- **Problem:** The lenient reader drops a `story` field on a screen, a page,
  a document, or a use case without an error. Both readers keep `story` on a
  removed component.
- **Impact if no action:** A receiver can accept and publish an index that
  the format forbids. The viewer then reads a story name or address in a
  record that must not have one.
- **Root question:** How do the index readers enforce where `story` belongs?
- **Options:**
  - **A.** Extend the existing placement checks. Effort: Small.
    - Add `story` to the reject lists of the screen, page, document, and
      use-case decoders.
    - Reject `story` on a removed record in `removed_validation.rs`.
    - Add a screen case to `index_modes_reject_fields_from_other_record_variants`,
      and a reader case for a removed component.
  - **B.** Give the removed component record `RemovedCatalogueComponent` its
    own fields, with no `story` field. Today it holds the
    `CatalogueComponentFields` of a current component. Effort: Large.
    - The readers decode a removed record with that type. The record shapes
      then drive the field ownership checks.
    - The projection of removed records builds that type, so it cannot
      publish `story`. The same review proposed this shape for the output of
      removed records too.
    - Cost: a new public field type, its generated TypeScript, and each
      caller and test that builds a removed component record.
  - **C.** Give each union decoder one field table that drives both its reads
    and its reject lists. A new field then needs one table edit, which gives
    its read on its own kind and its rejection on the others. Effort:
    Medium.
- **Left out:**
  - Drop the misplaced field, as the lenient reader does today. The receiver
    publishes the stored bytes, so the viewer still reads the field.
  - Change nothing. A receiver then accepts an index that the format
    forbids.
- **Wider fix:** B. Record shapes that cannot hold a misplaced field prevent
  the class in the readers and in the output of the projection. C prevents
  it in the reject lists of each future field.
- **Previous examples:**
  - Commit `b2196424d` of 2026-11-06 added the known-field placement checks
    of the public readers.
  - The review of 2026-11-28 found that no test covered the clear of `story`
    in the projection of removed records. The branch added one.
- **Related:**
  - `plans/follow-ups/index-readers-accept-any-story-url.md`: the same decode
    of `story`, and the same kind of decision, a new rejection in the
    index readers. Answer the two items together.
  - `plans/follow-ups/receiver-read-model-validation.md`: Mokly Cloud runs no
    core reader yet. The rejection of A, B, or C reaches Cloud uploads only
    after that task.
  - `plans/follow-ups/contract-violation-table-test.md`: the same reader
    contract. Its options A and D ask for one rejected document for each
    `ContractViolation`, so under them a new variant of A here adds a case
    there. On 2026-12-09 that item recommends H, a scheduled mutation run,
    which needs no such case.
  - [index-reject-lists-name-moved-fields.md](./index-reject-lists-name-moved-fields.md):
    the same code and a shared fix. Its option A removes five moved fields
    from the reject lists to which A here adds `story`. Its option B, its
    wider fix, is C here, and it waits for the answer here. The wider fix
    here is B. The two A options do not conflict.
  - [merge-trusts-stored-item-outcomes.md](./merge-trusts-stored-item-outcomes.md):
    a weak link. It names this item as a case of its class: a stored
    `ask the user` outcome that held a merge, although no condition held.
    Neither item waits for the other.
  - [route-reveal-one-visibility-rule.md](./route-reveal-one-visibility-rule.md):
    the same code. Its **Location**, `packages/viewer/src/shell/selection.ts:99-172`,
    holds the `story` read at `selection.ts:172` that this item cites. The
    change that lands second adapts. Neither item waits for the other.
  - [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md):
    the same file. Its option B replaces the contract error helpers, also the
    import of `crates/mokly-model/src/removed_validation.rs`, where A here
    adds a rejection. The change that lands second adapts. Neither item
    waits for the other.
  - [usage-record-format-versions.md](./usage-record-format-versions.md): a
    weak link, the same readers. Its option E runs the readers of the last
    release on new output, and A here adds rejections to the current
    readers. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
  - [test-index-edits-keep-unknown-fields.md](./test-index-edits-keep-unknown-fields.md):
    a weak link, the same test. That item names
    `index_modes_reject_fields_from_other_record_variants` as a test that adds
    fields of other record kinds on purpose, and A here adds a screen case to
    it. Neither item waits for the other.
- **Recommendation:** A. It closes both paths with the reader rules that
  exist, at Small effort. B best protects the format over time, because the
  type then cannot hold the field.
- **Action:** decide after merge, because option A adds a rejection to the
  strict and the lenient reader, and a new rejection needs the user's approval.
