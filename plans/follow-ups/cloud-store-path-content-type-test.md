# Cloud tests miss per-path asset types

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 403 and its check. The check changed the recommendation from B to A.
- **Location:** `crates/mkc-store-pg/src/blob.rs:47-74`, the `publication_file` lookup, which selects `publication_files::content_type` at line 65, `crates/mkc-store-pg/tests/maintenance/blob_durability_tests.rs:112-168`, the test `identical_hashes_are_scoped_to_projects_and_exact_incarnations`, `crates/mkc-store-pg/tests/maintenance/records.rs:85-94`, the `file` helper, `crates/mkc-publications/src/_tests_/reservation_content_type_tests.rs:70-96`, the reservation test, `crates/mkc-catalogue-server/src/_tests_/support.rs:134-159`, the mocked store of the catalogue server tests, `scripts/cloud/publication_smoke_catalogue.py:21`, the publication smoke, and `docs/protocol/cloud/catalogue-hosting.md:116-120`.
- **Reason:** The cloud already sends the type of each path, and the new test goes into a cloud crate whose files the branch does not change.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Blob row:** a row of the `blobs` table, one stored copy of the bytes of
    one content hash in one cloud project.
  - **Publication file row:** a row of the `publication_files` table, one
    path of one publication with its hash and its content type.
  - **Content type:** the HTTP header that tells the browser how to read a
    file.
- **Background:**
  - `docs/protocol/cloud/catalogue-hosting.md:116-120` says that a file
    response carries the MIME type that ingest recorded for its indexed path,
    under the Mokly content type rule. Identical bytes at paths with
    different extensions keep distinct MIME types.
  - Paths with identical bytes share one blob row. Each path keeps its own
    type in its publication file row. The blob row also has a `content_type`
    column, which holds the type of the first path that reserved the hash.
  - `publication_file` joins the two tables and selects
    `publication_files::content_type`. Both columns have the Diesel type
    `Text`, so a swap to `blobs::content_type` compiles.
  - The reservation test `reservation_stores_declared_types_and_charset_parameters`
    gives a `.pjp` path and a `.txt` path the same bytes. It checks the types
    that the reservation passes to the store, which is a mock.
  - The catalogue server tests take each type from a mocked store, at
    `support.rs:134-159`. The publication smoke checks only HTML types. The
    CLI smoke, `scripts/cloud/publication_smoke_cli.py`, reads no content
    type. No committed archive has identical bytes under two extensions.
  - The real Postgres tests in `crates/mkc-store-pg/tests/maintenance/`
    store shared blobs. But their `file` helper copies the type of the blob
    into the path row, at `records.rs:91`, so the two types are always equal
    there.
  - Since #664 merged on 2026-12-03, ingest types each path with
    `delivered_content_type` of `crates/mokly-content-types`
    (`crates/mkc-publications/src/reservation/reserve.rs:213`), which gives
    `text/html; charset=utf-8` for HTML. Before #664, ingest used
    `mime_guess`, which gives `text/html`. So blob rows reserved before that
    deploy hold a type that differs from new path rows of the same extension.
- **Problem:** A change of the store lookup to `blobs.content_type` would
  still pass every cloud check. The store lookup is the only layer of the
  delivery path without a check.
- **Impact if no action:** A storage or delivery regression can give an
  imported asset the type of another path, and no cloud check fails.
- **Root question:** How do the checks prove that each published path keeps
  its own content type after storage and delivery?
- **Options:**
  - **A.** Add a real Postgres test that stores two paths with one blob and
    reads both types back through `publication_file`. Give one path a type
    that differs from its blob row, because the `file` helper copies the blob
    type. Put it next to the shared-blob tests in
    `crates/mkc-store-pg/tests/maintenance/blob_durability_tests.rs`. A
    covers the database lookup. Effort: Small.
  - **B.** Extend the publication smoke with one generated `.pjp` and one
    `.txt` that share bytes. Check both response headers on the catalogue
    origin. One request pair covers the real store and the HTTP response.
    Effort: Medium.
  - **C.** Apply B, and remove the redundant type from the blob record. This
    needs a migration decision, which
    [unread-blob-content-type.md](./unread-blob-content-type.md) holds.
    Effort: Large.
- **Left out:**
  - Add another case to the mocked reservation test. A mocked store cannot
    fail on the lookup.
  - Derive the type at delivery. It breaks the rule that delivery sends the
    type that ingest recorded.
  - Drop the blob type with no new check. It leaves the lookup without a
    check.
  - A test through the real reservation on Postgres. The mocked reservation
    test already checks the types that the reservation passes to the store,
    and A checks the store, so this test only adds the cost of a full ingest.
  - A new case in the catalogue server tests. Their store is a mock, so the
    case cannot fail on the lookup.
  - A lint that bans reads of `blobs.content_type`. A lint is a new gate,
    which needs the user, and C removes the column that it would guard.
- **Wider fix:** C. Only publication paths would then carry a stored type.
  The column removal waits for the user in
  [unread-blob-content-type.md](./unread-blob-content-type.md).
- **Previous examples:** None found.
- **Related:**
  - [unread-blob-content-type.md](./unread-blob-content-type.md): the same
    cause. Its option C is the removal of C here, and it waits for the user.
    C here conflicts with its options A and B. A here does not wait for it.
  - [blob-publication-files-query-unused.md](./blob-publication-files-query-unused.md):
    the same file. No product code calls the plural `publication_files`
    query of `crates/mkc-store-pg/src/blob.rs:76`. Neither item waits for
    the other.
- **Recommendation:** A. It catches the named change at the lowest layer,
  the only one without a check, at Small effort. C best protects the data
  model.
- **Action:** fix after merge, apply A, because it adds a test outside the
  files of the diff, and no user meets the gap.
