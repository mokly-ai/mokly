# Scratch files can reach the installed output

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 58 of round 2 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`, "Spill
  cleanup lacks an automated regression test", and its finding check: the
  blocked wider fix of that finding. Changed on the same day: the item
  recommends the structural fix C, which reverses no decision, in place of
  the stage check B.
- **Location:** `crates/mokly-static/src/comparison_deferred.rs:43-58`
  (`DeferredDocuments::save`) and `:67-97` (`write_embedded`),
  `crates/mokly-static/src/stage_writer.rs:179-185` (`deferred_documents`)
  and `:40-62` (`StageWriter::open`), `crates/mokly-static/src/transaction.rs:16`
  (`BEFORE_DOCUMENT_MEMORY_LIMIT`) and `:189-221` (`install`),
  `crates/mokly-static/src/ownership.rs:21` (`ownership::validate`) and
  `:87-92`, `crates/mokly-static/src/reservation.rs:88-102` (`cleanup`),
  `docs/protocol/mokly-export.md:89-90` and `:136-139`,
  `docs/protocol/mokly-export-recovery.md:74-75`,
  `docs/protocol/mokly-export-safety.md:65-66`, and
  `docs/protocol/mokly-component-review-validation.md:7-9`.
- **Reason:** Fix C is Medium and reaches files that the branch does not
  change, the `Files` trait at `crates/mokly-static/src/filesystem.rs:35` and
  `crates/mokly-static/Cargo.toml`, although commit `2b3abade3` of the branch
  added the spill in `crates/mokly-static/src/comparison_deferred.rs`.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Stage:** the private directory under the reservation of the output,
    where `mokly build` writes each output file before it installs the
    output.
  - **Held documents:** the equal before documents of a comparison that the
    writer keeps until the embed scan ends, because a later file can embed
    one of them. It can hold the route alone for an unread document.
    `DeferredDocuments` in
    `crates/mokly-static/src/comparison_deferred.rs` holds them.
  - **Spill files:** the scratch files that hold the bytes of held
    documents once their memory budget is full. The budget is
    `BEFORE_DOCUMENT_MEMORY_LIMIT`, 16 MiB, at
    `crates/mokly-static/src/transaction.rs:16`. The files live in the
    `.before-documents` directory of the stage, at
    `crates/mokly-static/src/stage_writer.rs:179-185`.
  - **Ownership marker:** the `.mokly-export-artifact` file that lists every
    output file with its digest and size.
  - **Retention test:** the helper `assert_marker_and_retention`, at
    `crates/mokly-static/src/_tests_/comparison/marker_tests.rs:37`. It checks
    the exact before files and the bytes of each late embed target.
    `static_generation_keeps_only_different_or_required_before_documents` and
    `restores_late_embed_targets_and_removes_the_scratch_directory` call it.
- **Background:**
  - `docs/protocol/mokly-export.md:89-90` says that the marker lists every
    file of the output. The build writes each file into the stage, and
    `install`, at `crates/mokly-static/src/transaction.rs:189-221`, moves the
    whole stage into place as the output.
  - `install` checks the earlier output, the backup, with
    `ownership::validate`, at `crates/mokly-static/src/ownership.rs:21`. It
    does not check the stage. The next build runs the same check on the
    output, at `transaction.rs:86`, and rejects an entry that the marker
    does not list, at `ownership.rs:85-90`.
  - `docs/protocol/mokly-export.md:136-139` states the hold. The comparison
    output holds at most 16 MiB of before documents that repeat a current
    document, until it knows which ones the before side embeds. It keeps the
    rest in the private stage, "and no such file enters the output".
  - In a build with Changes and a comparable or removed entry, the
    comparison writer defers equal before documents that the scan has yet
    to retain. It holds the bytes of
    inspected documents in a buffer of up to 16 MiB and spills any that
    exceed the remaining budget. `DeferredDocuments::save`
    creates the files, and `DeferredDocuments::write_embedded` removes their
    directory with `remove_stage` before the stage is installed. It renders
    a deferred unread route when the scan retains it. Each before document
    renders at most once in the writer.
  - So a missed removal would install the spill files as unlisted entries,
    against the rule of `docs/protocol/mokly-export.md:136-139`. Before
    2026-12-02 the writer tests used small documents, so removing the
    `remove_stage` call passed them. Only a one-time build that forced the
    spill had checked the cleanup.
  - The fix of that finding on 2026-12-02 made the spill limit a parameter of
    `StageWriter::open`. The production opener, `open_stage` of the output
    transaction, passes `BEFORE_DOCUMENT_MEMORY_LIMIT`. The test
    `restores_late_embed_targets_and_removes_the_scratch_directory`, in
    `crates/mokly-static/src/_tests_/comparison/embed_tests.rs:160`, runs the
    retention test with a limit that splits the held documents between
    memory and scratch, on an in-memory stage. It asserts the restored bytes
    of each late embed target and that no scratch entry is left.
    `unresolved_local_addresses_keep_all_buffered_and_spilled_documents`, in
    the same file, does the same for the fallback that keeps every held
    document. Both tests cover the spill of the comparison writer only.
  - With the original scan of every before document, the spill ran in
    normal use. On 2026-12-02, a build of `examples/basic`
    with the base equal to `HEAD` held 720 before documents that equal their
    current pages, 23.62 MB raw, more than the 16 MiB budget. No gate build
    reached the path before that fix: the static delivery build uses
    `--no-changes`, and the other static fixtures are small.
  - Only the stage is removed recursively, under
    `docs/protocol/mokly-export-recovery.md:74-75`. The reservation holds
    `stage/` and `backup/`, under `docs/protocol/mokly-export-safety.md:65-66`.
    `reservation::cleanup`, at `crates/mokly-static/src/reservation.rs:88-102`,
    ends with a non-recursive `rmdir` of the reservation.
  - Commit `bfb41cfe8` (PR #629, 2026-11-30) added the streaming stage
    writer. Commit `2b3abade3` of the branch above added the hold, the
    spill, `crates/mokly-static/src/comparison_deferred.rs`, and the rule of
    `docs/protocol/mokly-export.md:136-139`. The plan of that branch records
    the hold and the spill as an implementation call of 2026-12-02, not as a
    user decision.
  - On 2026-11-03 the user decided that Mokly checks data once, where it
    enters from outside, and trusts the output that it builds.
    `docs/protocol/mokly-component-review-validation.md:7-9` keeps that
    decision. For that reason,
    [finalized-artifact-mutation.md](./finalized-artifact-mutation.md)
    leaves out a filesystem check before installation.
- **Problem:** Installation trusts the stage. No check compares the stage with
  the files that the marker lists before the stage becomes the output, so a
  writer that leaves an unlisted entry, such as a missed spill removal,
  publishes it. A spill file in the output breaks the rule of
  `docs/protocol/mokly-export.md:136-139` that no such file enters the
  output.
- **Impact if no action:** A regression in any writer can ship stray files in
  the output. The next build into the same directory then fails its ownership
  check until someone removes them.
- **Root question:** How does a build keep the scratch files that a writer
  leaves in the stage out of its installed output?
- **Options:**
  - **A.** Change nothing. The retention test of 2026-12-02 guards the spill
    of the comparison writer. Other writers keep no guard before
    installation. Effort: Small.
  - **B.** Before `install` moves the stage, run `ownership::validate` on the
    stage, the check that the next build already runs. Fail the build on an
    unlisted entry. It catches a leak from any writer, whatever its name.
    Cost: one walk of the stage in each build, a new build failure, and a
    sentence in `docs/protocol/mokly-export-recovery.md`. It is also a second
    check of output that Mokly built, so it reverses the user decision of
    2026-11-03, at `docs/protocol/mokly-component-review-validation.md:7-9`.
    So B needs the user. B keeps the rule of
    `docs/protocol/mokly-export.md:136-139` and makes the build fail when a
    writer breaks it. Effort: Small.
  - **C.** Spill into one unnamed scratch file on the file system of the
    output, through a new `Files` method, for example `tempfile::tempfile_in`
    in the stage. The operating system deletes the file, and the file never
    has a name in the installed tree. No cleanup code exists to forget, and
    the rule for recursive removal does not change. The spill stays in the
    private stage, so the rule of `docs/protocol/mokly-export.md:136-139`
    holds as written. Cost: behaviour for each platform, `O_TMPFILE` or
    unlink on Unix and delete-on-close on Windows, a new method of `Files` at
    `crates/mokly-static/src/filesystem.rs:35`, and a new runtime dependency
    in `crates/mokly-static/Cargo.toml`, such as `tempfile`, which is a
    development dependency today, or its `std` form. It guards only the
    spill. Effort: Medium.
  - **D.** Put the spill files in a directory that the transaction owns,
    outside the tree that it installs, and keep the retention test. Cost: it
    changes three rules: the spill in the private stage, at
    `docs/protocol/mokly-export.md:138-139`, the recursive removal of the
    stage alone, at `docs/protocol/mokly-export-recovery.md:74-75`, and the
    contents of the reservation, at
    `docs/protocol/mokly-export-safety.md:65-66`. Without that change, a
    missed removal leaves the reservation not empty, so `reservation::cleanup`
    fails at its `rmdir`, and the next build stops as reserved. Code must
    still remove the named files, and it guards only the spill. Effort:
    Medium.
  - **E.** Remove the byte hold and the spill. Keep only the routes of the
    deferred equal documents. After the scan of the public files and the
    generated resource check, read each retained document from the before
    generation, with a cancellation check first. It removes
    `comparison_deferred.rs`, the scratch, and up to 16 MiB of memory. The
    retention test covers the read. Cost: one more capture restore or render
    for each inspected equal document that the scan retains late. When the
    scan falls back to keeping every equal document, the writer rereads any
    inspected document that it deferred. It replaces the byte hold and the
    spill, an implementation call of
    2026-12-02 in the plan of the branch above, and it removes the hold of
    the rule of `docs/protocol/mokly-export.md:136-139`. That changes a
    requirement, so E needs the user and a one-time measurement. Effort:
    Medium.
- **Left out:**
  - Check only the written inventory. Spill files bypass it, so it fails the
    goal.
  - A named spill in the temporary directory of the operating system. Where
    that directory is in memory, such as tmpfs, the spill fails the 16 MiB
    bound, and a crash leaves named files that no cleanup owns. C keeps the
    scratch on the file system of the output.
- **Wider fix:** C. It is the structural fix: the spill never has a name in
  the stage, so no cleanup can be missed. B is a detection fix that also
  covers other writers, but it reverses the user decision of 2026-11-03.
- **Previous examples:** None found. A search of the commit messages of
  `origin/main` for stray, leftover, scratch, and unlisted entries finds no
  earlier writer that left an entry in the stage. The spill of 2026-12-02 is
  the first writer of scratch files in the stage.
- **Related:**
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    options B and D hold more documents in `DeferredDocuments`, which E here
    removes. Neither item waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C gives the writer the embedding edges of the files that the
    closure walk reads. The walk reads only HTML documents and stylesheets,
    and the static reader also reads the other XML types and files of
    unknown type. So the writer keeps the hold, the spill, and the fix of C
    here for those files, unless the closure reads them too. That option
    waits for the user. Neither item waits for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    it cites the write loop of `DeferredDocuments::write_embedded`, at
    `crates/mokly-static/src/comparison_deferred.rs:73-92`, which E here
    deletes and C here changes. Neither item waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): it cites
    the same write loop, which E here deletes and C here changes. Neither
    item waits for the other.
  - [finalized-artifact-mutation.md](./finalized-artifact-mutation.md): it
    leaves out a filesystem check before installation, under the user
    decision of 2026-11-03. B here is such a check, so B stays an option that
    needs the user. Neither item waits for the other.
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    option B reads the before documents through the ordered stream, and its
    second pass writes each deferred route through the hold that C here
    changes and E here removes. Under E here, that second pass also reads
    the Inspect routes that the scan keeps late. Neither item waits for the
    other.
- **Recommendation:** C. It is the structural fix, and it reverses no
  decision. D changes two rules and keeps named files. B covers other
  writers too, but only the user can choose it, because it adds a build
  failure and reverses the decision of 2026-11-03.
- **Action:** fix after merge, apply C, because it changes the spill on each
  platform and is Medium.
