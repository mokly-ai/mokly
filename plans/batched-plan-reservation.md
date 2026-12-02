# Batched Plan Reservation

Status: Active. On branch `calummoore/conductive-batched-upload-plan-oc1h`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

The plan request of `mokly publish` reserves every declared file in one serializable transaction. For each distinct hash it reads the project's blob row and inserts one when none exists, and it inserts one publication file row for each path. A file with its own hash so costs three statements, and each statement waits for one database round trip. A Conductive pull-request publish declares 26,070 files. On `main`, behind a proxy that adds about 2.2 ms to each round trip, that plan took 202.8 s with 78,254 round trips. Without the proxy it took 6.1 s.

This change sends the reservation as set-based statements of at most 1,000 rows. The statement count then grows with the number of chunks, not with the number of files. The change keeps the rows, the answers to the CLI, the canonical blob lock order, and the retry and error behaviour of the transaction, with one exception that the user accepted: a rejected plan is decided on its first snapshot and writes nothing. It changes no protocol doc, no migration and no boundary type. It does not change the completion transaction, the blob requests or the retention paths.

## Decisions And Design Calls

- **User decision, 2026-12-02:** option C of `plans/follow-ups/plan-reservation-round-trips.md`, set-based reservation statements. The alternatives were A, measure the first large production publish only, B, raise the load-balancer timeout, and D, move the reservation into an asynchronous step. Reason: on 2026-12-01 Cal asked for performance work on the pull-request build and publish of Conductive. The orchestrator chose C on 2026-12-02.
- **User design calls, 2026-12-02:** keep the canonical blob lock order of `docs/protocol/cloud/persistence-publication-storage.md`. Chunk the statements at about 1,000 rows. Do not change `crates/mkc-publications/src/reservation/mod.rs` or `finish.rs`, because workspace 435 changes them. Expect no protocol change.
- **User goal, 2026-12-02:** with a release API, local Postgres, a proxy that adds about 2.2 ms to each round trip, and a synthetic plan of 26,070 files with their own hashes plus the 48.7 MB Conductive index, the plan request ends in under 10 s. Measure 11,030 and 60,000 files too.
- The items below hold the design calls of this plan. Each passed the decision test of the `decisions-and-findings` skill, so none waits for the user. The options check of 2026-12-02 is merged into each item. It changed the recommendations of items 1 and 4.
- **Design call, 2026-12-02, from the implementation:** `reserve_blobs` receives a new row for every hash, built from the hash's first path, also when the snapshot read found a row. The read row still decides the checks, the keys of the paths and the pending list. Reason: Postgres checks the proposed row against the blob constraints before `ON CONFLICT` takes over, and the snapshot row of a referenced blob has no `unreferenced_at`, so it fails `(ref_count = 0) = (unreferenced_at IS NOT NULL)` as a proposed row with a zero count. A new row also gives every inserted row a fresh incarnation, which keeps the retention rule that a new incarnation has a new object key. The rejected alternative was a default `unreferenced_at` in the statement, which would let a row that the collector deleted after the snapshot come back with its old incarnation until the path insert fails.

- **User decision, 2026-12-02, review item 1:** a rejected plan is decided on its first snapshot and writes nothing (option A). So when another transaction changes a lower hash after the snapshot while a higher hash fails its check, the plan answers from the snapshot without the retry that the per-file loop made. The alternatives were B, upsert the checked blob rows before a rejection so that such a change fails the attempt and the store retries, and C, repeat the per-file writes, paths included, before a rejection. Reason: no row and no stored file differs, and the CLI usually reaches the same final answer. The unit test `reservation_rejects_the_first_bad_hash_without_writing_blobs_or_paths` pins the rule. B is the follow-up item `plans/follow-ups/rejected-plan-skips-race-retry.md`.
- **Review call, 2026-12-02, review item 4:** the test fixtures move to the batch calls, and the single-row calls `blob`, `insert_blob` and `insert_publication_file` go, because the `plans` skill requires every consumer of a replaced way to move when the plan completes. The user confirmed on 2026-12-02 that no other open branch adds a call to them. This replaces the last sentence of option A of item 3.

Replaced ways:

- The single-row reservation calls `Blobs::blob`, `Blobs::insert_blob` and `Blobs::insert_publication_file` → the batch calls `project_blobs`, `reserve_blobs` and `insert_publication_files`. Consumers: the reservation, moved in Milestone 3, and the test fixtures in 18 test files of `mkc-store-pg` and `mkc-publications`, moved in Milestone 5. Deleted in Milestone 5.

Contract owners:

- [Persistence: publication storage](../docs/protocol/cloud/persistence-publication-storage.md), section "Canonical Blob Lock Order". It stays unchanged.
- [Publication upload](../docs/protocol/cloud/publication-upload.md) and [retention](../docs/protocol/cloud/retention.md). They stay unchanged.
- The [store interface README](../crates/mkc-store-interface/README.md), the [store README](../crates/mkc-store-pg/README.md) and the [publications README](../crates/mkc-publications/README.md).

## Design Items

### Terms

- **Canonical blob lock order:** the rule of the storage protocol that a transaction inserts and locks blob rows in ascending project, then bytewise hash order.
- **Reference trigger:** `publication_file_reference`, an `AFTER INSERT` row trigger on `publication_files`. For each new path it checks the publication state and adds one to `blobs.ref_count`, which locks the blob row.
- **Chunk:** one statement's share of the rows, at most 1,000.
- **Upsert:** an `INSERT … ON CONFLICT (project_id, hash) DO UPDATE` statement. Postgres inserts each input row or locks the row that it conflicts with, one input row after the other.
- **Snapshot read:** a plain read inside the serializable transaction. It sees the rows as they were when the transaction started, and it takes no row lock.

### 1. Insert and lock blob rows in one ordered pass

- **Severity:** High. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mkc-publications/src/reservation/reserve.rs:101-159`, `crates/mkc-store-pg/src/blob.rs:71-125`.
- **Background:** Today the loop handles one hash at a time in ascending order. It reads the row from the snapshot, checks it, inserts it when it is missing, and attaches the paths, so the reference trigger locks the row before the loop moves to the next hash. The protocol requires that inserts follow the lock order, because the insert of a new hash can wait on a concurrent inserter of the same hash. Plans of different sizes cut their chunks at different hashes. The collector can mark a row as deleting, or delete it, while a plan runs.
- **Problem:** A set-based reservation must insert the missing rows and lock the existing rows with few statements. It must still take every row in ascending hash order, also across chunk boundaries that differ between two plans. It must also give `main`'s answer when the collector races the plan.
- **Root question:** How does a set-based reservation insert or lock every blob row in canonical order with a bounded number of statements, and still decide each hash from the transaction snapshot, as `main` does?
- **Options:**
  - **A.** One ordered upsert per chunk with `DO UPDATE SET size = blobs.size` and `RETURNING`, and checks on the returned rows. Postgres inserts or locks each row in input order, and the no-op update returns every current row. It writes one extra row version for each existing hash. Its conflict check reads the current rows, so a row that the snapshot shows as deleting, and that the collector deleted since, gets a fresh row where `main` answers unavailable. Effort: Medium.
  - **B.** One ordered upsert per chunk with `DO UPDATE SET size = blobs.size WHERE false`, then one locking read of the chunk, `SELECT … FOR KEY SHARE`, and checks on the read rows. Postgres locks a conflicting row and checks that the snapshot sees it before it evaluates `WHERE false`, so the upsert inserts or locks in input order and writes nothing to existing rows. The race above retries once and then gets a fresh row, where `main` answers unavailable. Effort: Medium.
  - **C.** A PL/pgSQL function in a new migration that runs the per-hash loop of `main` on the server, in one call. It keeps each per-row statement and its server time. It needs a migration and moves the checks of the reservation into SQL. Effort: Large.
  - **D.** Two statements per chunk. First a snapshot read of the chunk's rows, like `main`'s `blob` read, and the checks of item 4 on those rows. Then B's ordered upsert, which inserts the new rows and locks the existing rows in input order. Same statement count as B, no extra row versions, and a rejected plan takes no blob lock. In the race where the collector deletes a row after the snapshot, the upsert inserts a fresh row beside the snapshot's old one. The path insert then meets the old version in its foreign-key check or in the reference trigger, and fails the transaction with a serialization failure, which the store retries, as on `main`. D depends on those checks, so a race test pins them. Effort: Medium.
- **Left out:**
  - Lock the existing rows with `SELECT … ORDER BY … FOR UPDATE`, then insert the missing rows. Inside a chunk it takes a higher existing row before a lower new row. Example: plan 1 inserts hash L in its first chunk and locks hash H in its second, and plan 2 holds H and L in one chunk. Plan 2 locks H, then waits on L, while plan 1 holds L and waits on H. It breaks the canonical order.
  - Insert every new row first and let the reference trigger lock the existing rows. It breaks the order in the same way.
  - Pipelined single-row statements. The set-based options are better on every point: pipelining keeps the server work of three statements per file, and it needs an asynchronous driver beside Diesel.
  - Advisory locks per hash. D is better on every point: they add a statement per chunk and a second lock order that every blob inserter must take, which changes the storage protocol.
  - A per-project lock that serializes the plans of one project. It helps only when inserts leave the canonical order, and it makes a main-branch publish and a pull-request publish of one project wait for each other.
  - `MERGE`. In Postgres 16 it has no `RETURNING` and locks a matched row only through an update, so it adds nothing to the upsert.
  - Insert the missing rows in separate short transactions. A rejected plan would leave unreferenced rows, and the reserved rows must stay the same.
- **Wider fix:** D, with item 3 A, because the store call sorts its own input and owns the order, so the order survives a new chunk size or a new caller.
- **Previous examples:** `crates/mkc-store-pg/src/blob_locks.rs` takes ordered `FOR UPDATE` pre-locks for the deletes that cascade to blob rows.
- **Recommendation:** D. The plan first recommended B. The options check showed that B and A change the answer of a race with the collector, while D keeps `main`'s answer at the same statement count as B.
- **Action:** Design call, because the task message chose option C and the canonical order, and D changes no requirement.

### 2. Keep the reference trigger for each path

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mkc-db/migrations/202609271200_project_owned_blobs/up.sql:48-78`.
- **Background:** The server does four kinds of work for each inserted path: the reference trigger, the two foreign-key checks, and the index inserts. The trigger reads the publication row and updates one blob row. A multi-row insert removes the round trips, not this server work. On 2026-12-02, `EXPLAIN ANALYZE` of a 1,000-row path insert took 33 to 36 ms: 22 ms in the trigger and 6 to 7 ms in the foreign-key checks. A 1,000-row upsert took 7 to 12 ms, and a 1,000-row snapshot read took 1 to 3 ms.
- **Problem:** The server work for each path stays in the plan request after the round trips are gone.
- **Root question:** Which server work for each path stays after batching, and does it fit the 10-second goal at 26,070 files, with room for the 60,000-file quota?
- **Options:**
  - **A.** Keep the row trigger. No migration. The server work stays at about 50 µs per file, about 1.3 s at 26,070 files and 3 s at 60,000 files. Effort: Small.
  - **B.** A new migration that replaces the insert branch of the trigger with a statement trigger over a transition table. It updates each blob row once per statement with the number of new paths, and it must lock those rows in canonical order. It changes a trigger that release and deletion paths share. Effort: Medium.
- **Left out:**
  - Set `ref_count` in the blob insert and skip the trigger for reservations. B is better on every point: the trigger guards every insert path, and a bypass needs a session flag.
  - Drop the stored counter and find references with `EXISTS`. The collector's zero-reference claim and grace interval depend on the counter, so this is a retention redesign with a migration and a protocol change.
  - Drop the blob foreign key. It removes a guard to save one lookup for each path.
- **Wider fix:** None, because the trigger is a per-row guard and not a class of defect.
- **Previous examples:** None found.
- **Recommendation:** A. The measured server work fits the goal with room. Milestone 4 measures the whole request.
- **Action:** Design call, because A changes nothing at the boundary. A miss of the goal under A stops the work, as the task message says.

### 3. The store owns the chunks and their order

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Code structure.
- **Location:** `crates/mkc-store-interface/src/blob.rs:47-87`.
- **Background:** The `databases` skill keeps queries in the store crates and the business rules in the service crates. The canonical order and the statement size are database concerns. After the change, only test fixtures call the single-row calls `blob`, `insert_blob` and `insert_publication_file`, for example `crates/mkc-store-pg/tests/maintenance/lock_order_tests.rs:242-245`.
- **Problem:** Someone must split the rows into chunks of 1,000 and keep the chunks in canonical order.
- **Root question:** Where do the statement size and the row order of the reservation live, so that no caller can break them?
- **Options:**
  - **A.** Three batch calls on `Blobs`: a snapshot read of many hashes of one project, `reserve_blobs`, and `insert_publication_files`. Each sorts its input into canonical order and sends it in chunks of 1,000 rows. The reservation calls each once. The single-row calls stay for the test fixtures that use them. Effort: Small.
  - **B.** The reservation splits the rows and calls a chunk-sized store call for each chunk. The order then depends on each caller. Effort: Small.
- **Left out:**
  - One statement for all rows. It fails the design call of a bounded statement.
  - One store call that runs the whole sequence with the checks as a callback. The checks are business rules, which the `databases` skill keeps out of the store crate.
- **Wider fix:** A.
- **Previous examples:** `insert_publication_screen_views` in `crates/mkc-store-pg/src/publication_screens.rs:27-53` takes every row and sends statements of at most 1,000 rows.
- **Recommendation:** A. The store then guarantees the order and the size for every caller.
- **Action:** Design call, because the choice changes no behaviour at the boundary.

### 4. Check every hash before the first write

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `crates/mkc-publications/src/reservation/reserve.rs:101-159`.
- **Background:** Today the loop reads each row from the snapshot and checks it before it writes that hash. A row that the collector is deleting answers that the upload is unavailable, as `docs/protocol/cloud/retention.md` requires. A declared size that differs from the row answers an invalid bundle with the artifact-digest reason. For one hash, the deleting check comes first. The first failing hash in hash order decides the answer.
- **Problem:** The batch calls separate the reads, the blob writes and the path writes, so the checks need a place among them.
- **Root question:** Which rows do the checks read, and do they run before or after the writes, so that each plan gets `main`'s answer, also a plan that races the collector?
- **Options:**
  - **A.** Reserve all blob rows, then check the rows that the reserve step returns, in hash order, then attach all paths. The checks then read rows after the writes, which changes the answer of a collector race. Effort: Small.
  - **B.** Per chunk: reserve its rows, check them, attach their paths. A rejected plan can attach the paths of earlier chunks before the transaction rolls back, and the checks read rows after the writes. Effort: Small.
  - **C.** Read every blob row of the plan from the snapshot, in chunks. Check every hash in hash order. Reserve all rows with the ordered upsert. Attach all paths. A rejected plan takes no blob lock and inserts no row. Pairs with item 1 D. Effort: Small.
- **Left out:**
  - Attach the paths first and let the trigger reject a deleting row. The trigger then answers with an internal error instead of the unavailable answer.
  - Run the checks in SQL. They are business rules that map to service errors, and the `databases` skill keeps them in the service.
- **Wider fix:** None, because this is the order of one call site.
- **Previous examples:** None found.
- **Recommendation:** C. The plan first recommended A. The options check showed that `main` decides each hash from the snapshot before it writes, and only C keeps that rule.
- **Action:** Design call, because C keeps every answer of `main`.

## Milestone 1: Documentation

Depends on: none

The boundary behaviour and the canonical lock order stay, so no protocol doc changes. The READMEs change with the code in Milestones 2 and 3.

- [x] Confirm that no protocol doc states a statement count or names the single-row reservation calls.

## Milestone 2: Batched store calls

Depends on: 1

The store interface gains three batch calls. The Postgres store implements them with the statements of items 1 and 3, and keeps the single-row calls.

- [x] Add the red Postgres tests of the three calls, with stub bodies that return wrong values. See them fail on their assertions. They cover chunk boundaries, unsorted input, existing and new rows, and the reference counts.
- [x] Add a lock-order test of `reserve_blobs` in both directions: an existing lower hash held by another transaction, and a new lower hash that another transaction is inserting. Without a timeout or a sleep, it shows that the call takes no higher row before it gets the lower one.
- [x] Add a race test: the collector deletes a row after the reservation's snapshot read and before its reserve step. The attempt fails with a serialization failure that the store retries, and no path references the deleted row.
- [x] Implement the three calls in a new `crates/mkc-store-pg` module. Move the row mappings out of `blob.rs`, which is near the file cap.
- [x] Update the store interface and store READMEs.

## Milestone 3: Reservation uses the batch calls

Depends on: 2

`reserve_candidates` in `crates/mkc-publications/src/reservation/reserve.rs` reads every hash, checks each in hash order, reserves every blob row, and attaches every path, with one call each.

- [x] Add the red unit test of the batched calls. See it fail on its assertion.
- [x] Change `reserve_candidates`. Keep `mod.rs` and `finish.rs` unchanged.
- [x] Move the reservation mocks of the existing unit tests to the batch calls, with every assertion kept.
- [x] Update the publications README.

## Milestone 4: Verification, commit, review, and pull request

Depends on: 2, 3, 5, 6

- [x] Prove that the reserved rows and the answers to the CLI stay the same for the same plans, on `main` and on the branch. Save the proof under `.context/batched-upload-plan/`. Evidence: `.context/batched-upload-plan/reports/equivalence-main-vs-branch.txt`.
- [x] Measure 11,030, 26,070 and 60,000 files on the branch with the method of the baseline. The goal is under 10 s at 26,070 files. Evidence: `.context/batched-upload-plan/reports/series-branch.txt` and `.context/batched-upload-plan/reports/repeat-series.txt`. The baseline is `.context/batched-upload-plan/reports/baseline-main.txt`, and the statement costs are in `.context/batched-upload-plan/measure/explain.txt`.
- [ ] Run the targeted tests, the repository suite and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report.
- [ ] Delete this plan and `plans/follow-ups/plan-reservation-round-trips.md` when the `plans` skill says, under "Deleting the plan". Update the follow-up items that link the deleted item.
- [ ] Open the pull request. Its description gives the decisions and the design calls of this plan with their dates, a permalink to this plan, and the follow-up items that the change adds.

## Milestone 5: Review round 1 fixes

Depends on: 2, 3

The first review round found four items to fix now. The findings file of the branch holds them. The user answered item 1 on 2026-12-02.

- [x] Item 4: move the test fixtures to the batch calls and delete the single-row calls, `BlobRow::new_reservation` and the `Insertable` derive.
- [x] Item 5: one shared recorder module for the reservation unit tests, in place of the map-backed fake store.
- [x] Item 2: a unit case in which the retried attempt reads a new snapshot and the pending upload carries the fresh key.
- [x] Item 3: one sort-then-split helper for the three store calls, and a Postgres test that logs every proposed row and checks the statement bound and the order across statements.
- [x] Item 1: state the rule of the user decision in the doc comment of `reserve_candidates`.

## Milestone 6: Review round 2 fixes

Depends on: 5

The second and last review round found five items to fix now. Its check removed a sixth. The findings file of the branch holds them.

- [x] Item 6: the shared recorder fails one write of one attempt with a serialization failure through the real transaction adapter, at the path insert and at the blob upsert. The wider fix is the follow-up item `plans/follow-ups/transaction-callbacks-can-hide-store-failures.md`.
- [x] Item 7: a statement count shows one read for 1,000 hashes and two reads for 1,001.
- [x] Item 8: rejection rows for two sizes of one new hash, and for a deleting lower hash before that conflict. The unstated protocol rule is the follow-up item `plans/follow-ups/plan-size-conflict-rule-unstated.md`.
- [x] Item 9: one grouping before the transaction gives the hash count and the groups of every attempt, and a test reads the count.
- [x] Item 10: the publications README entry no longer states the write order, and the store interface README entry of `blob.rs` keeps the style of the list.
