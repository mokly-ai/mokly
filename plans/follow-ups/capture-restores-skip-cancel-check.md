# Capture restores skip the cancellation check

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/conductive-snapshot-capture-5knn`, when it removed the head
  read of the comparison writer. It keeps the cancellation work from
  finding 3 of round 1 of the implementation review of the branch
  `calummoore/comparison-copies-by-reference-nvrk`, and its finding check.
- **Location:** `crates/mokly-compare/src/capture_generation.rs:173-186`
  (`render` and `comparison_document`),
  `crates/mokly-compare/src/projection_removed.rs` (the read loop of `details`),
  `crates/mokly-compare/src/projection_inputs.rs:47`,
  `crates/mokly-static/src/comparison_output.rs:42` and `:60` (the calls of
  `projection_removed::details` and `projection_workspace::apply` in
  `append`), and
  `docs/protocol/mokly-terminal-errors.md:68-69`.
- **Reason:** The fix changes `capture_generation.rs`,
  `projection_removed.rs`, and `projection_inputs.rs` in
  `crates/mokly-compare`, which the branch that found it did not change, and
  the extra reads happen only in a cancelled build, which installs no output.

- **Terms:**
  - **Capture:** `CapturedGeneration` in
    `crates/mokly-compare/src/capture_generation.rs`, a bounded in-memory
    store of one side's compressed views. It reads every other view from its
    source session.
  - **Capture restore:** a read of a view that a capture keeps. It
    decompresses the stored bytes and decodes the tree, and it renders
    nothing.
  - **Removed entry:** a base catalogue entry that the working tree no longer
    has. Its entry detail lives in the comparison generation of the build.
  - **Checkpoint:** `writer.checkpoint()`, the cancellation check of the
    private stage writer, in `crates/mokly-static/src/stage_writer.rs:137-139`
    and `:175-177`. A cancelled build stops there with `Error::Cancelled`.
  - **First interrupt:** the first SIGINT, SIGTERM, or SIGHUP that
    `mokly build` or `mokly publish` receives. It cancels the command.
- **Background:**
  - `docs/protocol/mokly-terminal-errors.md:68-69` says: "The first interrupt
    cancels source reads, graph preparation, and queued renders, then drains
    the sidecar pool." A render that already runs finishes, so a fix can only
    stop a read before it starts.
  - In a build with Changes, `CatalogueAssembler::assemble` projects the
    workspace of each current detail, at
    `crates/mokly-static/src/assembly.rs:154`. Each projection task checks
    cancellation before it starts, at
    `crates/mokly-static/src/comparison_details.rs:75`. Then `assemble` calls
    `comparison_output::append`, at `assembly.rs:155`.
  - `append` builds the details of removed entries with
    `projection_removed::details`, at
    `crates/mokly-static/src/comparison_output.rs:42`, before it calls the
    comparison writer `write_before` at line 45. `projection_removed::details`, at
    `crates/mokly-compare/src/projection_removed.rs`, reads the base document
    of each plan of each removed entry through `result.before.render`. It
    copies only the usage of the document into the matching detail view.
    Removed pages
    and Markdown documents have plans without a viewport and details without
    views, so their reads copy nothing.
  - Neither `append` nor `details` checks cancellation before or between
    these reads. `StageWriter::comparison`, at
    `crates/mokly-static/src/stage_writer.rs:146-156`, makes no check either.
    The first check after the loop is the checkpoint of `write_before`, at
    `crates/mokly-static/src/comparison_files.rs:76`. Since commit
    `10379ccb7`, each read of the writer follows a checkpoint.
  - Whether a read checks by itself depends on `result.before`:
    - `NativeBase`, in `crates/mokly-cli/src/changes_base.rs`, is the base
      provider of `build` and `publish`, and it keeps no base. It keeps the
      defaults of `find_kept` and `keep`, which return none, at
      `crates/mokly-compare/src/base_render.rs:149-151` and `:160-166`. So
      `crates/mokly-compare/src/base_classification.rs:202-206` passes the
      base generation itself. It does not pass the checking `BaseReader`,
      which Serve uses when it reuses the base generation of an earlier
      classification.
    - The capture first reserves room for its own size and for the result of
      the base validation: the document count, the warnings, and the authored
      resource list, `RenderSummary` in `crates/mokly-graph/src/types.rs:62-69`.
      When they fit the 256 MiB base bound, `DEFAULT_BASE_CAPTURE_BYTES` in
      `crates/mokly-compare/src/capture_weight.rs:9`, the base generation is a
      capture. Its `render` reads `comparison_document`, at
      `crates/mokly-compare/src/capture_generation.rs:173-186`. A kept view
      restores with no check, at lines 177-184. Another view reads
      `comparison_document` of the source session, at
      `crates/mokly-graph/src/session.rs:191-200`, which makes no check before
      its read.
    - When they do not fit, `capture_with_bound` returns the base session
      without a capture, at
      `crates/mokly-compare/src/comparison_capture.rs:114-117`. Its `render`,
      at `crates/mokly-graph/src/session.rs:207-209`, runs
      `CancellableWorkers::document`, which checks cancellation first, at
      `crates/mokly-cli/src/cancelled_work.rs:190-193`.
  - After the writer, `projection_workspace::apply` runs at
    `comparison_output.rs:60`. For each removed screen and component, it
    reads the base usage of each removed view with a before route and ready
    usage at `crates/mokly-compare/src/projection_inputs.rs:47`. The
    same-document skip protects paired views with equal bytes, so it does
    not apply to removed views. A kept view decodes its usage from the
    capture's document facts without restoring the whole document. On a
    capture miss or decode failure, the read goes to the source session
    without a cancellation check. Each write of the generation before these reads
    checks cancellation, at `crates/mokly-static/src/stage_writer.rs:238`.
  - `CapturedGeneration::check_cancelled`, at
    `capture_generation.rs:151-153`, asks its source. A session asks its
    workers, at `crates/mokly-graph/src/session.rs:136-138`, and
    `CancellableWorkers` reads the cancellation of the command.
  - A cancelled build prints `build cancelled` whatever error stops it.
    `pre_installation::settle`, at
    `crates/mokly-cli/src/pre_installation.rs:14-35`, turns each error after
    a requested cancellation into `BuildError::Interrupted`.
- **Problem:** When the first interrupt arrives while
  `projection_removed::details` reads a captured base, each later read of its
  loop still starts. A kept view restores, and another view reads its source
  session, all before the checkpoint of `write_before` at
  `comparison_files.rs:76`. The base
  usage reads at `projection_inputs.rs:47` can also start after the first
  interrupt.
- **Impact if no action:** A cancelled build can restore or read the remaining
  base documents of removed entries before it stops. Option A of
  `plans/follow-ups/terminal-interrupt-names-no-restores.md` stays untrue
  until these reads check.
- **Root question:** How does a build start no document read after its
  cancellation?
- **Options:**
  - **A.** Check cancellation directly before each read of the two loops. Call
    `result.before.check_cancelled()` before the read at
    `projection_removed::details` and before the base usage read at
    `projection_inputs.rs:47`.
    - The check at `projection_inputs.rs:47` also runs in each static
      projection task of `comparison_details::current`, which
      `crates/mokly-static/src/assembly.rs:154` calls. There it comes after
      the check of the task at
      `crates/mokly-static/src/comparison_details.rs:75`. Serve runs the same
      projections. When Serve reuses a base generation, `BaseReader` already
      checks each of these reads.
    - Add a regression test to
      `crates/mokly-compare/src/_tests_/projection/removed_tests.rs`. Its base
      mock reports cancellation after the first read. The test calls
      `projection_removed::details` with two removed views, and asserts that
      the second `render` does not start. It then calls
      `projection_removed::workspaces` and `projection_workspace::apply` for a
      removed screen whose classification holds a document with a before
      route and whose view has ready usage. With cancellation set, it
      asserts that `comparison_usage` does not start.
    - Four existing test files need a `check_cancelled` clause. In three of
      them, a strict base mock reads a removed entry. They are the test
      `historical_details_use_base_plans_without_inventing_workspace_or_view_evidence`
      in `removed_tests.rs`, the helper `result` in
      `crates/mokly-static/src/_tests_/comparison/support.rs`, and the helper
      `generation` in
      `crates/mokly-static/src/_tests_/comparison/marker_support.rs`. The
      fourth is `crates/mokly-static/src/_tests_/comparison_details_bases.rs`.
      Its strict helpers `reading` and `holding` answer `comparison_usage` and
      have no `check_cancelled` clause. The tests in
      `crates/mokly-static/src/_tests_/comparison_details_tests.rs` reach the
      read at `projection_inputs.rs:47` through them, for current entries.
    - Cost: it covers only these two loops, so a later reader of the base gets
      no check. Effort: Small.
  - **B.** Call `self.check_cancelled()?` first in
    `CapturedGeneration::comparison_document`, at
    `crates/mokly-compare/src/capture_generation.rs:176`. Every document read
    through it then checks cancellation, the reads of `render` included, on
    the base capture and on the head capture.
    - Other reads keep their own checks. `retained_comparison_input`, at
      `capture_generation.rs:137-150`, restores a kept view without this
      method, after the task check of
      `crates/mokly-compare/src/comparison_slots.rs:102-103`. `resource_bytes`
      and `render_props` go to the source without the new check.
    - `comparison_usage`, at `capture_generation.rs:108-113`, does not call
      this method. So B does not cover the reads at `projection_inputs.rs:47`.
      It also stops covering the loop of `projection_removed::details` when
      `plans/follow-ups/removed-detail-usage-restore.md` moves that loop to a
      usage read.
    - Add the regression test to
      `crates/mokly-compare/src/_tests_/capture_cancellation_tests.rs`, beside
      `a_retained_capture_forwards_cancellation_to_its_source`. A capture whose
      source reports cancellation returns that error from
      `comparison_document` of a kept view, and it restores nothing.
    - Two existing test files need a `check_cancelled` clause, because a test
      there reads `comparison_document` through a capture whose source mock
      has none. They are
      `a_failed_capture_restore_reads_its_side_source_instead_of_returning_an_error`
      in `crates/mokly-compare/src/_tests_/capture_restore_tests.rs`, and
      `untrusted_document_proof_preserves_restore_fallback_and_its_source_failure`
      in `crates/mokly-compare/src/_tests_/capture_usage_tests.rs`. Each other
      test in the repository that reads through a capture accepts any number
      of `check_cancelled` calls, or reads no document through the capture.
    - Cost: it changes shared `mokly-compare` behaviour that Serve also uses.
      The static writer gets an `Error::Render` that wraps the cancellation,
      and `build` still prints `build cancelled`. Effort: Small.
  - **C.** Do A and B. A stops the two live loops on every base, whatever read
    they use. B checks every later read through `comparison_document` of a
    capture. Cost: the costs of A and B together. Effort: Medium.
  - **D.** Read the base of every classification through a checking reader, as
    Serve reads a base generation that it reuses. `BaseReader`, in
    `crates/mokly-compare/src/base_reader.rs`, checks cancellation before each
    read, at lines 79-82. `base_classification.rs:202-206` uses it only when
    the base provider keeps the base generation for a later classification.
    D gives the reader a mode for a base generation that nobody keeps, and
    `build` and `publish` use that mode. Every base read then checks, the
    usage reads and the resource reads included, on a captured base and on a
    base without a capture.
    - `BaseReader` answers identity proofs only in the retained mode, at
      lines 139-141. The mode forwards the other proof modes too, or the
      comparison of a build reads more documents.
    - The mode keeps the rules for checking wrappers in
      `crates/mokly-graph/src/types.rs`. It returns no capture handle, under
      lines 119-121. It forwards no deferred restore, which reads the source
      without its check, under lines 145-147. `BaseReader` already drops a
      deferred restore, at line 193.
    - Its failure record releases the reused base generation, at lines 69-77.
      The mode releases nothing.
    - Extend the tests in
      `crates/mokly-compare/src/_tests_/scheduling/base_reader_tests.rs`,
      where `cancelled_reader_does_not_restore_or_forward_a_retained_input`
      covers a reused base. Nobody counted the other tests that D changes.
    - Cost: a read of the head capture keeps no check. The reader forwards
      each method of `RenderGeneration`. Effort: Medium.
- **Left out:**
  - Accept the extra reads. It fails the goal, and option A of
    `plans/follow-ups/terminal-interrupt-names-no-restores.md` then stays
    untrue.
  - Check cancellation once in `append`, before `projection_removed::details`.
    A cancellation during the loop still lets each later read start.
  - Check cancellation after each read. The read still starts.
- **Wider fix:** D. Both live loops read the base, and one of them reads
  through `comparison_usage`. D checks every read of the base in one reader,
  the usage and resource reads included, on both kinds of base. So a new
  reader of the base cannot miss the check. B checks only the reads through
  `comparison_document` of a capture. It misses the usage reads at
  `projection_inputs.rs:47` and the reads of a base without a capture. B also
  checks the head capture, but no read of the head capture lacks a check
  after the first interrupt today. `Reads::run` checks each assembly read, at
  `crates/mokly-static/src/assembly_views.rs:81`, and the comparison output
  reads no head document.
- **Previous examples:**
  - Commit `d935e6a66` (PR #199, 2026-10-25) put a cancellation check before
    each comparison document read, with the rule of
    `crates/mokly-static/src/_tests_/comparison/capture_tests.rs:1`:
    "Cancellation fences precede every document and resource read." That
    rule tests the reads of `write_before`.
  - Commit `bfb41cfe8` (PR #629, 2026-11-30) moved that check onto the stage
    writer.
  - Until commit `10379ccb7` (2026-12-02), `same_document` in
    `crates/mokly-static/src/comparison_files.rs` read the head document of
    each eligible route after its before read, with no check between them.
    So it could start a capture restore after cancellation.
- **Related:**
  - [terminal-interrupt-names-no-restores.md](./terminal-interrupt-names-no-restores.md):
    the same cause, a capture restore that starts after the first interrupt.
    Option A there changes "queued renders" to "queued renders and capture
    restores" in the interrupt rule of
    `docs/protocol/mokly-terminal-errors.md`. It waits for this item, because
    each option here adds the check that the reads of
    `projection_removed::details` lack.
  - [removed-detail-usage-restore.md](./removed-detail-usage-restore.md): the
    same loop of `projection_removed::details`. Its options B, C, and D move
    the loop to a usage read, so a kept view needs no restore. A view outside
    the capture then reads its source through `comparison_usage`. B here does
    not check that read, but A and D here do. Neither item waits for the
    other.
  - [head-capture-overflow-renders-twice.md](./head-capture-overflow-renders-twice.md):
    its option B writes each view that the head capture drops to a disk
    store, so that `CapturedGeneration::comparison_document` restores the
    view from disk. B here adds the check at the start of that method, so a
    restore from disk then also waits for the check. D here checks only the
    base, not the head capture. Neither item waits for the other.
  - [ordered-stream-jobs-skip-cancel-check.md](./ordered-stream-jobs-skip-cancel-check.md):
    the same class of cause, work that starts after a stop signal. Its option
    C moves the checks of queued jobs into the shared schedulers, the check of
    `comparison_slots.rs:102-103` included. The reads here run in a loop on the
    calling thread, not as scheduler jobs, so C there does not cover them.
    Neither item waits for the other.
  - [build-sigterm-exit-delay.md](./build-sigterm-exit-delay.md): the same
    class of cause, build work that continues after a stop signal. Neither
    item waits for the other.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the base usage read at `projection_inputs.rs:47`, which A here checks. Its
    options B and C remove or skip that read, and the check of A here goes
    with it. Neither item waits for the other.
  - [detail-view-match-copies.md](./detail-view-match-copies.md): it changes
    the matching views in `projection_removed::details` and the match at
    `projection_inputs.rs:36-40`, beside the reads that A here checks.
    Neither item waits for the other.
  - [unchanged-uncaptured-views-render-base.md](./unchanged-uncaptured-views-render-base.md):
    the same `crates/mokly-compare/src/capture_generation.rs`. Its option B
    adds a retained fact for each view that the base capture drops, beside
    the read methods that B here checks. Neither item waits for the other.
  - [parallel-snapshot-renders.md](./parallel-snapshot-renders.md): its
    option B reads the before documents of `write_before` through the
    ordered stream, with the same cancellation check before each read, and
    it changes the same strict test helpers `result` and `generation`. Under
    D here, its stream goes through the forward of `BaseReader`, at
    `crates/mokly-compare/src/base_reader.rs:220-230`. Neither item waits for
    the other.
  - [preparation-passes-skip-cancel-check.md](./preparation-passes-skip-cancel-check.md):
    the same class of cause, work that starts after a stop signal. There, two
    passes of graph preparation run on the preparing thread with no check.
    Its option F, a test for the class, covers graph preparation only, not
    the reads here. Neither item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): its
    option C rewrites the walk of `write_before`, whose checkpoint is the
    first check after the reads here. That walk keeps a check before each
    read. Neither item waits for the other.
- **Recommendation:** D. It stops both live loops on every base with the check
  that Serve already uses, and each new reader of the base gets the check
  too.
- **Action:** fix after merge, apply D, because it changes files of
  `crates/mokly-compare` that the branch that found it did not change, and
  the extra reads happen only in a cancelled build, which installs no output.
