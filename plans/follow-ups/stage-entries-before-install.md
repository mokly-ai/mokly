# Scratch files can reach the installed output

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 58 of round 2 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`, "Spill
  cleanup lacks an automated regression test", and its finding check: the
  blocked wider fix of that finding. Changed on the same day: the item
  recommends the structural fix C, which reverses no decision, in place of
  the stage check B.
- **Location:** `crates/mokly-static/src/comparison_scratch.rs:34-52`
  (`Scratch::save`, which creates the spill files) and `:63-68`
  (`Scratch::discard`, which removes them),
  `crates/mokly-static/src/comparison_deferred.rs:25-29`
  (`DeferredDocuments::save`) and `:37-52` (`write_embedded`),
  `crates/mokly-static/src/comparison_usage.rs:29-43` (`UsageStore::save`),
  `crates/mokly-static/src/comparison_pass_files.rs:62-67` (the two saves of
  `BeforeFiles::write`), `:88` and `:93` (the two removals in
  `BeforeFiles::close`), `:113` (the call of `BeforeFiles::discard` in
  `BeforeFiles::close_empty`), and `:116-120` (`BeforeFiles::discard`),
  `crates/mokly-static/src/stage_writer.rs:218-230` (`deferred_documents` and
  `scratch`) and `:48-74` (`StageWriter::open`),
  `crates/mokly-static/src/transaction.rs:16` (`BEFORE_DOCUMENT_MEMORY_LIMIT`)
  and `:189-252` (`install`), `crates/mokly-static/src/ownership.rs:21`
  (`ownership::validate`) and `:85-90`,
  `crates/mokly-static/src/reservation.rs:88-102` (`cleanup`),
  `docs/protocol/mokly-export.md:88-89` and `:139-143`,
  `docs/protocol/mokly-export-recovery.md:74-75`,
  `docs/protocol/mokly-export-safety.md:65-66`, and
  `docs/protocol/mokly-component-review-validation.md:7-9`.
- **Reason:** Fix C is Medium, and it changes the `Files` trait at
  `crates/mokly-static/src/filesystem.rs:35`, which no commit that added or
  moved the spill changed.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Stage:** the private directory under the reservation of the output,
    where `mokly build` writes each output file before it installs the
    output.
  - **Held documents:** the equal before documents of a comparison that the
    build keeps until the embed scan ends, because a later file can embed
    one of them. `DeferredDocuments` in
    `crates/mokly-static/src/comparison_deferred.rs` holds their bytes.
  - **Spill files:** the scratch files that `Scratch`, in
    `crates/mokly-static/src/comparison_scratch.rs:34-52`, writes into the
    stage once its memory budget is full.
  - **Ownership marker:** the `.mokly-export-artifact` file that lists every
    output file with its digest and size.
  - **Retention test:** the helper `assert_marker_and_retention`, at
    `crates/mokly-static/src/_tests_/comparison/marker_tests.rs:40`. It checks
    the exact before files and the bytes of each late embed target.
    `static_generation_keeps_only_different_or_required_before_documents` and
    `restores_late_embed_targets_and_removes_the_scratch_directory` call it.
- **Background:**
  - `docs/protocol/mokly-export.md:88-89` says that the marker lists every
    file of the output. The build writes each file into the stage, and
    `install`, at `crates/mokly-static/src/transaction.rs:189-252`, moves the
    whole stage into place as the output.
  - `install` checks the earlier output, the backup, with
    `ownership::validate`, at `crates/mokly-static/src/ownership.rs:21`. It
    does not check the stage. The next build runs the same check on the
    output, at `transaction.rs:86`, and rejects an entry that the marker
    does not list, at `ownership.rs:85-90`.
  - `docs/protocol/mokly-export.md:139-143` states the hold. The comparison
    output holds at most 16 MiB of before documents that repeat a current
    document, until it knows which ones the before side embeds. The output
    also holds up to 8 MiB of serialized base view usage for the closing
    projection. It keeps the excess in the private stage, and "Scratch files
    stay private".
  - A build with Changes writes its before documents in the view pass. The
    view pass is the step that reads, compares, and writes each view at its
    own turn, under `docs/protocol/mokly-build-pass.md`. It writes each
    before document whose bytes differ at once.
  - When no row compares and no entry is removed, the build then
    discards the pending generation that the view pass filled, so no file
    of the view pass reaches the output, under "Before Side Of A Build" in
    `docs/protocol/mokly-comparison-serving.md`.
  - The view pass saves the bytes of every equal before document, at
    `crates/mokly-static/src/comparison_pass_files.rs:65-67`, in
    `BeforeFiles::write`. A later before
    document or copied public file can still embed it. The view pass renders
    no before document again.
  - The view pass also saves the serialized base usage of each changed view
    with a viewport, at `comparison_pass_files.rs:62-64`, in `UsageStore` at
    `crates/mokly-static/src/comparison_usage.rs:29-43`. The closing
    projection reads that usage one view at a time.
  - Both stores keep bytes in memory up to a budget, and `Scratch::save`
    writes the rest as spill files:
    - The held documents spill into `.before-documents` above 16 MiB,
      `BEFORE_DOCUMENT_MEMORY_LIMIT` at `transaction.rs:16`.
    - The usage store spills into `.before-usage` above 8 MiB,
      `BEFORE_USAGE_MEMORY_LIMIT` at `comparison_usage.rs:14`.
    - `PendingComparison::scratch`, at
      `crates/mokly-static/src/stage_writer.rs:224-230`, puts both directories
      in the stage root.
  - Code must remove each spill directory before installation:
    - `Scratch::discard` removes it with `remove_stage`, at
      `comparison_scratch.rs:63-68`.
    - `BeforeFiles::close` removes the usage spill at
      `comparison_pass_files.rs:88`.
    - `DeferredDocuments::write_embedded` writes the held documents that the
      scan requires, and then removes their spill, at
      `crates/mokly-static/src/comparison_deferred.rs:43-51`.
    - `BeforeFiles::discard`, at `comparison_pass_files.rs:116-120`, removes
      both when the build drops the comparison generation.
      `BeforeFiles::close_empty` calls it at line 113, when the generation
      stays empty.
  - So a missed removal would install the spill files as unlisted entries,
    against the rule of `docs/protocol/mokly-export.md:139-143`. Before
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
    Since commit `ddb4bd310` of #734, both tests run through `BeforeFiles`, the
    writer of the view pass.
  - Commit `ddb4bd310` of #734 gave the usage store its own tests.
    `many_changed_views_keep_usage_within_the_buffer_limit`, in
    `crates/mokly-static/src/_tests_/comparison_usage_tests.rs:19`, asserts
    that no `.before-usage` entry is left after a spill.
    `failed_view_pass_abandons_spilled_base_usage_with_the_stage`, in
    `crates/mokly-static/tests/stage_tests.rs:84`, checks that a failed build
    removes that spill with the stage.
  - With the original scan of every before document, the spill ran in
    normal use. On 2026-12-02, a build of `examples/basic`
    with the base equal to `HEAD` held 720 before documents that equal their
    current pages, 23.62 MB raw, more than the 16 MiB budget. No gate build
    reached the path before that fix: the static delivery build uses
    `--no-changes`, and the other static fixtures are small.
  - Since the view pass, the build holds the bytes of every equal before
    document again. So the spill runs in normal use whenever they pass
    16 MiB:
    - Conductive is the repository `Firna-AI/conductive`, a large Mokly
      catalogue that the team uses to measure build time.
    - On its pull request #709, all 6,868 before documents equal their
      current pages. A build of #709 with the view pass, before #734 merged, wrote no before
      document.
    - So the view pass holds the bytes of all 6,868 documents. It keeps
      16 MiB of them in memory, spills the rest, and writes none of them.
    - Nobody measured the bytes or the time of that spill.
  - Only the stage is removed recursively, under
    `docs/protocol/mokly-export-recovery.md:74-75`. The reservation holds
    `stage/` and `backup/`, under `docs/protocol/mokly-export-safety.md:65-66`.
    `reservation::cleanup`, at `crates/mokly-static/src/reservation.rs:88-102`,
    ends with a non-recursive `rmdir` of the reservation.
  - Commit `bfb41cfe8` (PR #629, 2026-11-30) added the streaming stage
    writer. A commit of the branch above added the hold, the
    spill, and `crates/mokly-static/src/comparison_deferred.rs`. Commit
    `deb0bcc13` (#667, 2026-12-02) merged that branch, and it added the hold
    rule to `docs/protocol/mokly-export.md`. The plan of that branch records
    the hold and the spill as an implementation call of 2026-12-02, not as a
    user decision.
  - Commit `ddb4bd310` of #734 moved the spill code into `Scratch`, and it added the
    usage store and its 8 MiB rule. The 8 MiB bound is a design call of
    2026-12-03 in the plan of the view pass, not a user decision.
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
  `docs/protocol/mokly-export.md:139-143` that scratch files stay private.
- **Impact if no action:** A regression in any writer can ship stray files in
  the output. The next build into the same directory then fails its ownership
  check until someone removes them.
- **Root question:** How does a build keep the scratch files that a writer
  leaves in the stage out of its installed output?
- **Options:**
  - **A.** Change nothing. The retention test of 2026-12-02 guards the spill
    of the held documents, and
    `many_changed_views_keep_usage_within_the_buffer_limit` guards the spill
    of the usage store. Other writers keep no guard before installation.
    Effort: Small.
  - **B.** Before `install` moves the stage, run `ownership::validate` on the
    stage, the check that the next build already runs. Fail the build on an
    unlisted entry. It catches a leak from any writer, whatever its name.
    Cost: one walk of the stage in each build, a new build failure, and a
    sentence in `docs/protocol/mokly-export-recovery.md`. It is also a second
    check of output that Mokly built, so it reverses the user decision of
    2026-11-03, at `docs/protocol/mokly-component-review-validation.md:7-9`.
    So B needs the user. B keeps the rule of
    `docs/protocol/mokly-export.md:139-143` and makes the build fail when a
    writer breaks it. Effort: Small.
  - **C.** Spill into one unnamed scratch file on the file system of the
    output, through a new `Files` method, for example `tempfile::tempfile_in`
    in the stage. Make the change in `Scratch`, so that the held documents
    and the usage store each get one such file. The operating system deletes
    the file, and the file never has a name in the installed tree. No cleanup
    code exists to forget, and the rule for recursive removal does not
    change. The spill stays in the private stage, so the rule of
    `docs/protocol/mokly-export.md:139-143` holds as written. Cost: behaviour
    for each platform, `O_TMPFILE` or unlink on Unix and delete-on-close on
    Windows, a new method of `Files` at
    `crates/mokly-static/src/filesystem.rs:35`, and a new runtime dependency
    in `crates/mokly-static/Cargo.toml`, such as `tempfile`, which is a
    development dependency today, or its `std` form. It guards only the
    spill. Effort: Medium.
  - **D.** Put the spill files in a directory that the transaction owns,
    outside the tree that it installs, and keep the retention test. Cost: it
    changes three rules: the spill in the private stage, at
    `docs/protocol/mokly-export.md:142-143`, the recursive removal of the
    stage alone, at `docs/protocol/mokly-export-recovery.md:74-75`, and the
    contents of the reservation, at
    `docs/protocol/mokly-export-safety.md:65-66`. Without that change, a
    missed removal leaves the reservation not empty, so `reservation::cleanup`
    fails at its `rmdir`, and the next build stops as reserved. Code must
    still remove the named files, and it guards only the spill. Effort:
    Medium.
  - **E.** Remove the byte hold of the held documents and its spill. Keep
    only the routes of the equal documents. After the scan of the public
    files and the generated resource check, read each retained document from
    the before generation again, with a cancellation check first. It removes
    `comparison_deferred.rs`, the `.before-documents` spill, and up to 16 MiB
    of memory. On #709 it removes the hold of all 6,868 equal documents and
    reads none of them again. The retention test covers the read.
    - Cost: a build has no base capture, so each read again is a render of
      an equal document that the scan retains. Under the fallback that keeps
      every held document, the build renders every equal document again.
    - The usage store keeps its spill, so E still needs another option for
      `.before-usage`.
    - E changes two requirements: the hold of
      `docs/protocol/mokly-export.md:139-143`, and the decision at
      `docs/protocol/mokly-build-pass.md:240-243`. That decision rejects base
      reads after the view pass, because they render views again. E also
      replaces the byte hold, an implementation call of 2026-12-02 in the
      plan of the branch above. So E needs the user and a one-time
      measurement.
    - Effort: Medium.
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
  the first writer of scratch files in the stage. The usage store of commit
  `ddb4bd310` of #734 is the second.
- **Related:**
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    options B, C, and D remove staged before documents in the closing work,
    so they hold no more documents in `DeferredDocuments` than today. The
    user decided its option C, which can also read kept documents back from
    the stage. E here removes that hold. Neither item waits for the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same `UsageStore` and its spill into the private stage. Neither item
    waits for the other.
  - [base-only-fallback-copies.md](./base-only-fallback-copies.md): a weak
    link. Its option B changes a case of
    `unresolved_local_addresses_keep_all_buffered_and_spilled_documents`,
    which this item names. Neither item waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C gives the static build the embedding edges of the files that
    the closure walk reads, in place of its own scan. The view pass still
    learns each edge only at the turn of the view that holds it. A later
    document or copied public file can embed an earlier one. So the hold,
    the spill, and the fix of C here stay under that option. That option
    waits for the user. Neither item waits for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    it cites `crates/mokly-static/src/comparison_deferred.rs:37-52`, which
    holds the write loop of `DeferredDocuments::write_embedded`. C here changes
    how that loop reads a spilled document, and E here removes its byte
    hold. Neither item waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): it cites
    the same write loop, which C here changes and whose byte hold E here
    removes. Neither item waits for the other.
  - [finalized-artifact-mutation.md](./finalized-artifact-mutation.md): it
    leaves out a filesystem check before installation, under the user
    decision of 2026-11-03. B here is such a check, so B stays an option that
    needs the user. Neither item waits for the other.
  - `plans/follow-ups/pass-writer-repeats-equality-check.md`: the same store.
    Its option B stores the compared equality with each document of
    `DeferredDocuments`, whose byte hold option E here removes. Under E, that
    option stores the fact with the route alone. Neither item waits for the
    other.
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): the
    same function, `install` at `crates/mokly-static/src/transaction.rs:189-252`.
    That item changes the status of its `output.capture` span. The change
    that lands second adapts. Neither item waits for the other.
- **Recommendation:** C. It is the structural fix, and it reverses no
  decision. D changes three rules and keeps named files. B covers other
  writers too, but only the user can choose it, because it adds a build
  failure and reverses the decision of 2026-11-03.
- **Action:** fix after merge, apply C, because it changes the spill on each
  platform and is Medium.
