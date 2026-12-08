# Only tests call `Blobs::publication_files`

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`: a new problem outside the scope that the check of finding 403 found.
- **Location:** `crates/mkc-store-interface/src/blob.rs:69-70`, the `publication_files` method of the `Blobs` trait and its doc comment. `crates/mkc-store-pg/src/blob.rs:76-99`, its Postgres query. `crates/mkc-store-interface/src/store.rs:39`, the `Queries` trait, and `:90`, the transaction callback that hands tests a `&mut dyn Queries`. The 13 test calls in `crates/mkc-publications/tests/` and `crates/mkc-store-pg/`.
- **Reason:** The query is on `origin/main` before this branch, so it is outside the scope of its review, and no user meets the problem.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **`Blobs` trait:** the interface of the cloud blob store in
    `mkc-store-interface`. It holds the queries of the blob rows and of the
    publication file rows. `mkc-store-pg` implements it for Postgres.
  - **`Queries` trait:** the trait object that a store transaction hands to
    its callback. It joins `Blobs` and the other store traits.
  - **Publication file row:** a row of the `publication_files` table: one
    path of a publication, with its blob hash and its content type.
- **Background:**
  - `publication_file`, at `crates/mkc-store-interface/src/blob.rs:63-68`,
    reads one path of a publication. The catalogue server, the API, and the
    publication checks call it, such as at
    `crates/mkc-catalogue-server/src/lookup.rs:25`.
  - `publication_files`, at lines 69-70, reads every path of a publication
    in path order. Its doc comment says "Read the bounded complete accepted
    path inventory."
  - The tests call it on the `&mut dyn Queries` of a store transaction, so a
    test reaches it through the trait object, not through a Postgres
    connection.
  - `crates/mkc-publications/Cargo.toml:37` has a `test-support` feature,
    which `crates/mkc-api/Cargo.toml:78`, under `[dev-dependencies]` at line 76, turns on for its tests.
    `crates/mkc-store-pg/Cargo.toml` has no `[features]` section yet.
- **Problem:** No product code calls `Blobs::publication_files`. A search of
  `crates/` and `xtask/` for `.publication_files(` finds 13 calls, all in
  tests. Ten are in `crates/mkc-publications/tests/`. Three are in
  `crates/mkc-store-pg`, at `src/_tests_/build_pg/deletion_tests.rs:87`,
  `tests/maintenance/file_release_tests.rs:38`, and
  `tests/maintenance/blob_reservation_tests.rs:172`. The tests count paths
  or check the stored rows of a publication. The method is not dead code
  under the `git-commit` skill, because tests of live code use it.
- **Impact if no action:** The product interface keeps a query that only
  tests need, and its doc comment reads as a product need. Each change of
  the file rows must keep this query right too.
- **Root question:** Where does the read of the whole path inventory of a
  publication belong, when only tests use it?
- **Options:**
  - **A.** Keep the method in the `Blobs` trait. Change its doc comment to
    say that only tests read the whole inventory with it. Cost: the product
    trait keeps a method that only tests call. Effort: Small.
  - **B.** Move the query out of the `Blobs` trait into a test-support
    function of `mkc-store-pg`, behind a new `test-support` feature. The 13
    calls then need a Postgres connection to read the rows, because the trait
    object of a transaction no longer offers the method. Keep every
    assertion. Cost: it removes a trait method on `origin/main`, which needs
    the user, and it changes 13 test calls. Effort: Medium.
  - **C.** Delete the method, and give each test file its own count or row query.
    The query then has several copies, and it removes a trait method on
    `origin/main` too. Effort: Medium.
  - **D.** Add a lint that rejects a product trait method that only tests
    call. It catches the class, but it is a new gate, which needs the user.
    Effort: Medium.
- **Left out:** None. Each approach above is a lettered option.
- **Wider fix:** D. A lint is the only fix that covers the class. It is
  blocked until the user approves a new gate.
- **Previous examples:** None found.
- **Related:**
  - [cloud-store-path-content-type-test.md](./cloud-store-path-content-type-test.md):
    the same file. That item adds a real Postgres test of the content type
    of each path. Neither item waits for the other.
  - [unread-blob-content-type.md](./unread-blob-content-type.md): the same
    store files, for another field. That item decides which record holds the
    content type of a published file, and this query reads the type of the
    file row. Neither item waits for the other.
  - [rust-test-only-items.md](./rust-test-only-items.md): a shared wider fix.
    Its option B adds a lint for test-only items in product files, and D
    here is a lint of the same kind.
  - [rust-unused-public-items-check.md](./rust-unused-public-items-check.md):
    a shared wider fix. Its option B reports a public item of a product
    module whose only references are in test code, as D here asks, and it
    names this method as a case. Under A here the method stays, so that
    check needs a baseline entry for it. Neither item waits for the other.
- **Recommendation:** A. It makes the doc comment true at no risk, and the
  tests keep their simple reads. B gives a cleaner interface, but it changes
  13 test calls and removes a trait method on `origin/main` for a small gain.
- **Action:** fix after merge, apply A, because no user meets the problem,
  and A changes only a doc comment.
