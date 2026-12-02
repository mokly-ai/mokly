# The marker check reads each head view again

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 3 of round 1 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`, and
  its finding check. Corrected on 2026-12-02 after round 2 of that review:
  the head read has three paths, and a view that the head capture does not
  hold reads `Session::comparison_document`, which checks no cancellation.
- **Location:** `crates/mokly-static/src/comparison_files.rs:41` (the
  checkpoint of `write_before`) and `:90-126` (`same_document`, with its
  head reads at `:104` and `:120`),
  `crates/mokly-static/src/assembly.rs:91` and `:152`,
  `crates/mokly-static/src/assembly_views.rs:81`, `:119`, and `:142-145`,
  `crates/mokly-static/src/comparison_output.rs:20` (`append`),
  `crates/mokly-compare/src/capture_generation.rs:173-186` (`render` and
  `comparison_document`), and `crates/mokly-graph/src/session.rs:191`
  (`Session::comparison_document`).
- **Reason:** The recommended fix is Large, it reaches
  `crates/mokly-static/src/assembly_views.rs` and
  `crates/mokly-compare/src/capture_generation.rs`, which the branch does not
  change, and the extra read happens only in a cancelled build, which
  installs no output.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Marker:** `sameDocument: true` on a view of an entry detail. `build`
    sets it when the view's before render bytes equal its head render bytes
    at the same route, under `docs/protocol/mokly-shell-delivery.md:145-151`.
  - **Head render bytes:** the bytes of a view's current document without
    the frame probe parts. Assembly writes the current document, with the
    probe parts, under `static/mokly-generated/`.
  - **Head capture:** the bounded in-memory store of the head side's rendered
    views that the build check fills once. A read of a view that it does not
    hold goes to the head generation, which reads the render cache and the
    document store first, and renders the view only when neither holds it.
  - **Checkpoint:** `writer.checkpoint()`, the cancellation check of the
    private stage writer. A cancelled build stops there.
- **Background:**
  - The Severity, the Likelihood, and the Confidence of this item describe
    the cancellation bug: a head read that starts after cancellation. The
    Effort is the grade of option E, which also removes a cost of every
    build with Changes.
  - `write_before` in `crates/mokly-static/src/comparison_files.rs` reads
    each before document in route order. It calls the checkpoint before each
    one, at line 41. Then it scans the document for embedded documents.
  - For a view of a current screen or component whose `before` path equals
    its path, with both sides, `same_document` reads the head document of the
    same route at line 120, and compares the bytes. For a current page or
    Markdown document with the same path on both sides, it does the same at
    line 104. No checkpoint comes between the before read, the embed scan,
    and this head read.
  - The head read runs `CapturedGeneration::render`, which calls
    `comparison_document`, in
    `crates/mokly-compare/src/capture_generation.rs:173-186`. Neither
    function checks cancellation. The read takes one of three paths:
    - A view that the head capture holds restores with no check, at
      `capture_generation.rs:177-179`. The restore decompresses its bytes and
      its tree.
    - A view that the capture does not hold, or whose restore fails, reads
      `Session::comparison_document`, at `crates/mokly-graph/src/session.rs:191`.
      That method calls `Session::raw`, at
      `crates/mokly-graph/src/session_render.rs:52`, with no check. `raw`
      reads the render cache and the document store first, and it renders
      the view when neither holds it.
    - Only a head without a capture reads through `Session::render`, at
      `session.rs:207`, and the check of `CancellableWorkers::document`, at
      `crates/mokly-cli/src/cancelled_work.rs:186-189`. The build keeps no
      head capture when the validation summary of the head does not fit the
      256 MiB bound, at `crates/mokly-compare/src/comparison_capture.rs:113-116`.
  - At most one extra head read runs in each cancelled build: a restore of a
    few milliseconds, or a source read of a view that the capture does not
    hold, which can render the view. The build still ends as cancelled and
    installs no output. Under `docs/protocol/mokly-terminal-errors.md:64-65`,
    the first interrupt cancels queued renders and then drains the sidecar
    pool, so a render that already runs finishes. A fix can only stop a read
    before it starts.
  - `CatalogueAssembler::assemble` in `crates/mokly-static/src/assembly.rs`
    runs the view writes and the comparison output: it calls
    `assembly_views::write` at line 91, and `comparison_output::append` at
    line 152. So assembly reads every current document before the comparison
    output runs. Each read task checks cancellation at
    `crates/mokly-static/src/assembly_views.rs:81`, and the writer calls the
    checkpoint before each write at `:119`. At `:142-145` assembly holds the
    head render bytes and writes them through `frame_probe::inject`.
  - So every build with Changes reads each eligible head view a second time.
    That cost is not new. Before the branch, the after writer of the
    comparison output read every head view again, after a checkpoint, to
    write its after snapshot. The marker check keeps that second read only
    for the eligible views.
  - A view that neither the head capture nor the render cache holds renders
    again for this check.
    [head-capture-overflow-renders-twice.md](./head-capture-overflow-renders-twice.md)
    lists these reads. It measured 43 to 49 ms for each render of a dropped
    view while 4 sidecars rendered in parallel on 4 cores, on Conductive, a
    large Mokly catalogue in the repository `Firna-AI/conductive`. The marker
    check renders one view at a time, in the loop of `write_before`.
  - The rule at `crates/mokly-static/src/_tests_/comparison/capture_tests.rs:1`
    reads "Cancellation fences precede every document and resource read."
    The head read breaks it.
  - On 2026-12-01 the branch chose that the writer reads each eligible head
    view once, as the earlier after writer did, to set the marker. On
    2026-12-02 it chose that a failed head read uses the error mapping of a
    failed before read and fails the build. The test
    `a_failed_head_render_on_an_eligible_route_fails_the_before_write`, at
    `crates/mokly-static/src/_tests_/comparison/capture_tests.rs:128`,
    asserts that.
  - Both choices were agent calls under the decision test, not user
    decisions: a design call of the plan of the branch, and a call of its
    orchestrator. So a fix can reverse them without the user.
  - `docs/protocol/mokly-shell-delivery.md:145-151` requires only that the
    marker holds exactly when the bytes are equal. It does not say how the
    build compares them.
- **Problem:** When cancellation arrives during the before read or the embed
  scan, the writer still starts the head read of that route. The read can
  restore a captured view, or read a view that the capture does not hold
  through `Session::comparison_document` and render it, before the next
  checkpoint.
- **Impact if no action:** A cancelled build can do one more document
  restore or render before it stops. Every build with Changes also keeps the
  second read of each eligible head view, and renders again each one that
  the head capture and the render cache dropped.
- **Root question:** How does the before writer compare each before document
  with its current document without a read that no cancellation check comes
  before?
- **Options:**
  - **A.** Check cancellation directly before each head read in the writer.
    The check comes before the read starts, so it covers all three paths of
    the read. Add a regression test that signals cancellation as the before
    read returns. It keeps the second head read of each build, and the
    renders of dropped head views in it. Other reads of a captured generation
    stay without a check. Effort: Small.
  - **B.** Route the before reads and the head reads of the writer through
    one writer method that checks cancellation before it reads. Use the same
    regression test. It keeps the second head read of each build, and it
    protects only the reads that call its method. Effort: Small.
  - **C.** Record the SHA-256 of the head render bytes of each current
    document where assembly writes it, at `assembly_views.rs:142`, before
    `frame_probe::inject`. `assemble` carries the digests from
    `assembly_views::write` to `comparison_output::append`, which passes
    them to `write_before`. Compare them with the digest of the before bytes
    in `same_document`.
    - Each document gets one read, after its check, and the writer makes no
      head read.
    - Performance: the second head read goes, and no dropped head view
      renders again for the marker check.
    - It ties the marker to the bytes that the build publishes.
    - Cost: it reverses the choice of 2026-12-01 that the writer reads each
      eligible head view, and the choice of 2026-12-02 on a failed head
      read. It removes the test
      `a_failed_head_render_on_an_eligible_route_fails_the_before_write`,
      whose behaviour no longer exists. It hashes every current document in
      a build with Changes.
    - Tests: the `head_reads` assertion of the helper
      `assert_marker_and_retention`, at
      `crates/mokly-static/src/_tests_/comparison/marker_tests.rs:37`,
      asserts no head read. Two tests call that helper:
      `static_generation_keeps_only_different_or_required_before_documents`
      and `restores_late_embed_targets_and_removes_the_scratch_directory`, at
      `crates/mokly-static/src/_tests_/comparison/embed_tests.rs:157`. A new
      case sets cancellation as the before read returns. Effort: Medium.
  - **D.** Call `self.check_cancelled()?` first in
    `CapturedGeneration::comparison_document`, at
    `crates/mokly-compare/src/capture_generation.rs:176`. Every document read
    through `comparison_document` then checks cancellation, the reads of
    `render` included. The check comes before the restore of a held view and
    before the read of the source for a view that the capture does not hold.
    Add two regression cases in `mokly-compare`: after cancellation, a held
    view starts no restore, and a view that the capture does not hold starts
    no `comparison_document` read of the source. Other reads keep their own
    checks:
    `retained_comparison_input`, at `capture_generation.rs:137-150`, restores
    a captured view without this method, after the task check of
    `crates/mokly-compare/src/comparison_slots.rs:98-99`, and
    `resource_bytes` and `render_props` go to the source without the new
    check. Cost: it changes the
    shared `mokly-compare` behaviour that the kept base of Serve also uses.
    The static writer gets an `Error::Render` that wraps the cancellation.
    By a search of 2026-12-02, 11 test files of `mokly-compare` name
    `CapturedGeneration`, and 20 name it or `comparison_capture`. Some of
    them need a `check_cancelled` expectation, about nine by an estimate
    that nobody checked. It keeps the second head read of each build.
    Effort: Medium.
  - **E.** Do C and D, with the two regression cases of D. D stops every
    document read through `comparison_document` after cancellation, and C
    removes the second head read and the renders of dropped head views in
    it. Cost: the costs of C and D together. It reverses the two choices of
    the branch, removes the test of a failed head read, hashes every current
    document in a build with Changes, and changes the shared `mokly-compare`
    behaviour that the kept base of Serve also uses. Effort: Large, because
    C and D are each Medium, and E needs both changes in two crates, with the
    tests of each.
- **Left out:**
  - Carry the equal-document flag of the classification into the result.
    The choice of 2026-12-01 rejected it, because the flag lives in
    `mokly-compare`, which Serve shares, and it also needs equal retained
    metadata. The flag exists only when `Pairing::preserves_document_paths`
    holds, so it breaks the "exactly when" of
    `docs/protocol/mokly-shell-delivery.md:145-151`.
  - Check cancellation after both reads. The extra read still starts.
  - Accept the extra read. It fails the goal, and it leaves the rule of
    `capture_tests.rs:1` untrue.
- **Wider fix:** D. B protects only the reads that call its method. D checks
  every document read through `comparison_document` of the captured
  generations of the build. It leaves out `retained_comparison_input`,
  `resource_bytes`, and `render_props`.
- **Previous examples:** Commit `d935e6a66` (PR #199, 2026-10-25) put a
  cancellation check before each comparison document read, with the rule of
  `capture_tests.rs:1`. Commit `bfb41cfe8` (PR #629, 2026-11-30) moved that
  check onto the stage writer.
- **Related:**
  - [head-capture-overflow-renders-twice.md](./head-capture-overflow-renders-twice.md):
    the same head reads of `same_document`, among the second renders of
    dropped head views. C and E here remove these two reads. B there removes
    every second render. Neither item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): the
    same function, `same_document`. Its options B, C, and D each drop the
    byte check of pages and Markdown documents, and with it the head read at
    line 104. The two fixes edit the same lines, so the second one rebases
    on the first.
  - [terminal-interrupt-names-no-restores.md](./terminal-interrupt-names-no-restores.md):
    the same class of cause, a capture restore or a source read that starts
    after the first interrupt, in
    `crates/mokly-compare/src/capture_generation.rs`. The head read here can
    start either one, and D and E here add the check for both. The head read
    is not a queued job, because `write_before` runs it on the calling
    thread, so the rule that A there writes does not cover it. Neither item
    waits for the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): the same
    `write_before`, and `faces` in `comparison_output.rs`, whose `append` C
    and E here change. That item measures the copy loops of before
    resources and faces. Neither item waits for the other.
  - [embedded-document-closures.md](./embedded-document-closures.md): its
    option C replaces the embed scan of the document loop of `write_before`,
    at `crates/mokly-static/src/comparison_files.rs:44`, which C and E here
    also change. It names the test
    `static_generation_keeps_only_different_or_required_before_documents`,
    whose helper `assert_marker_and_retention` holds the `head_reads`
    assertion that C and E here change. Neither item waits for the other.
  - [build-sigterm-exit-delay.md](./build-sigterm-exit-delay.md): the same
    class of cause, build work that continues after a stop signal. Neither
    item waits for the other.
  - [detail-view-match-copies.md](./detail-view-match-copies.md): until
    2026-12-02, `same_document` held a seventh copy of the view match rule of
    that item. It now finds the marked view by its route, so the copy is
    gone. C and E here change `same_document` and keep that route match.
    Neither item waits for the other.
  - [removed-detail-usage-restore.md](./removed-detail-usage-restore.md):
    `CapturedGeneration::render` and `comparison_document`, which D and E
    here change. Neither item waits for the other.
  - [ordered-stream-jobs-skip-cancel-check.md](./ordered-stream-jobs-skip-cancel-check.md):
    its option C removes the check of `Reads::run` at `assembly_views.rs:81`
    and moves it into the shared scheduler. C and E here rely on a check
    before each assembly read, which stays in the scheduler. Neither item
    waits for the other.
  - [asset-copies-retain-payloads.md](./asset-copies-retain-payloads.md): the
    same `write_before`. That item changes its resource and public file
    copies, and C and E here change its document loop. Neither item waits
    for the other.
  - [page-write-window-head-of-line.md](./page-write-window-head-of-line.md):
    the same function, `Writes::document` in
    `crates/mokly-static/src/assembly_views.rs`. Options C and E here record
    the digest of each head view there, at line 142, and option B there
    writes each view as soon as its render ends. The second fix rebases on
    the first. Neither item waits for the other.
  - [stage-entries-before-install.md](./stage-entries-before-install.md): the
    same `write_before`. Its option E, which it does not recommend, reads
    each embedded equal document again after the scan, and that read needs a
    cancellation check first, as this item asks for each document read.
    Neither item waits for the other.
- **Recommendation:** E. D is the wider fix, and C adds the removal of the
  second head read and of the repeated renders of dropped head views.
- **Action:** fix after merge, apply E, because the fix rule applies the
  wider fix D first, and C adds the removal of the second head read. E
  reaches `crates/mokly-static/src/assembly_views.rs` and
  `crates/mokly-compare/src/capture_generation.rs`, which the branch does not
  change, and the extra read happens only in a cancelled build, which
  installs no output.
