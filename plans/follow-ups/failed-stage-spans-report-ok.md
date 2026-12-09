# Failed encode and capture spans report ok

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 203 of round 1 of the review of branch
  `calummoore/smaller-json-milestone-7-family-files-jxf1`, with the
  `output.capture` span that its check found outside the scope.
- **Location:**
  - `crates/mokly-static/src/detail_files.rs:110-115`: the static `detail.build`
    span, and the handling of its result after the span closes.
  - `crates/mokly-server/src/detail_encoding.rs:25`: the Serve
    `detail.build` span, which has no `err` attribute.
  - `crates/mokly-static/src/transaction.rs:203-206`: the `output.capture`
    span.
  - `crates/mokly-cli/src/serve_trace.rs:106-108` and `:191-196`, and
    `crates/mokly-cli/src/serve_trace_fields.rs:42`: how the timing reporter
    sets `status`.
  - `docs/protocol/mokly-timings.md:20-21` and `:33-34`: the status rule.
- **Reason:** The defect touches only the opt-in timing output of a failed
  encode or capture, and the command still reports the correct error.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Timing span:** a `tracing` span whose name is a stage that
    `crates/mokly-cli/src/serve_trace_stages.rs` allows. With
    `--debug-timings`, the reporter writes a start record and an end record
    for it.
  - **`detail.build`:** the timing stage of the encode of one detail file, in
    `build`, `publish` and Serve.
  - **`output.capture`:** the timing stage that moves the installed output to
    a backup directory during the install of a static build.
  - **`err` attribute:** the option of `tracing::instrument` that sends an
    ERROR event when the function returns `Err`.
  - **Preset pattern:** a stage span that opens with `status = "error"` and
    records `status = "ok"` only after its work succeeds.
- **Background:**
  - `docs/protocol/mokly-timings.md:20-21` says that span ends add
    `durationMs` and `status`, `ok` or `error`. Lines 33-34 say that `ok`
    means that a phase returned successfully. Lines 26-27 say that no error
    text is logged.
  - The reporter writes `status: "error"` only when the span records
    `status = "error"`, or when it receives an ERROR event while it is open.
    Otherwise it writes `ok`. A later `status` record replaces an earlier one.
    See `crates/mokly-cli/src/serve_trace.rs:108` and `:191-196`, and
    `crates/mokly-cli/src/serve_trace_fields.rs:42`.
  - On 2026-12-09, 24 stage functions under `crates/` take their status from
    the `err` attribute. One of them, `render.document` at
    `crates/mokly-graph/src/session_render.rs:51-56`, puts `err` on its own
    line. A closure span, `info_span!(...).in_scope(...)`, has no such
    attribute.
  - The code already uses three patterns that give a closure span its status:
    - The preset pattern. `review.base-commit` uses it at
      `crates/mokly-compare/src/base_selection.rs:55-59`, and `upload.plan` at
      `crates/mokly-publish/src/exchange.rs:99-108`. On 2026-12-09, 34 stage
      sites use it: 24 spans made with `info_span!` and 10 instrumented
      functions. Commit
      `d935e6a66` (#199) brought it.
    - An ERROR event inside the span. The background `render.document` span
      sends one when its read fails, at
      `crates/mokly-graph/src/background_render.rs:31-40`. That is what the
      `err` attribute does for a function.
    - A span that opens with `status = "ok"` and records `error` on a
      failure. `render.inputs.seed` uses it at
      `crates/mokly-graph/src/render_inputs.rs:218-231`, and `watch.action`
      at `crates/mokly-cli/src/serve_rebuild.rs:133-146`. The instrumented
      function `serve.background` at
      `crates/mokly-server/src/background.rs:90` also opens with `ok`. So
      does the `changes.classify` span of a build without Changes, at
      `crates/mokly-cli/src/build_prepare.rs:135-136`, whose work cannot
      fail.
  - The last two patterns fail open: a span that misses its ERROR event or its
    `error` record reports `ok` on a failure. The preset pattern fails
    closed: a span that misses its `ok` record shows `error` on every
    successful run.
  - In `build` and `publish`, `Encodings::run` runs the shared family
    encoder inside a `detail.build` closure span, at
    `crates/mokly-static/src/detail_files.rs:110-114`. It stores the result
    after the span closes, at line 115. `identity::finalize` reaches this code
    through `detail_files::write`, at `crates/mokly-static/src/identity.rs:36`.
    The encoder returns `EncodeError::TooLarge`
    for a family file above 64 MiB, at
    `crates/mokly-model/src/detail_encoding.rs:109-111`, and it can return
    internal errors.
  - Before commit `b513abd6d`, which writes one detail file for each family,
    the static code encoded each detail with `json(detail)`. That call could
    not fail, so the span had no failure to report.
  - Serve encodes in `EncodedDetails::encode`. Its
    `#[tracing::instrument(name = "detail.build", skip_all)]` at
    `crates/mokly-server/src/detail_encoding.rs:25` has no `err`. Serve
    encodes with `FamilyOutput::Serve` and never gets `TooLarge`. It can still
    get an internal encoder error, and line 49 returns `EncodeError::Slots`
    when the revision range is missing.
  - `install` in `crates/mokly-static/src/transaction.rs` moves the installed
    output to the backup inside `info_span!("output.capture").in_scope(...)`,
    at lines 203-206. It returns the failure after the span closes. The
    parent span `output.install` has the `err` attribute, at line 189. So a
    failed capture ends the parent with `error` and the child with `ok`.
    `origin/main` has the same lines.
  - 13 stage sites set no status: both `detail.build` spans,
    `output.capture`, both `index.build` spans, the background
    `render.document` span, `render.inputs`, `graph.prepare.routing-records`,
    `graph.prepare.stylesheet-roots` and the four `render.store.*` functions.
    Of these, only the three spans of this item wrap work that can return an
    error and report no failure. The background `render.document` span sends
    its ERROR event, and the others return no `Result`.
  - A new stage span made with `info_span!` most likely copies the preset
    pattern, which 24 such spans use. So the fix of these three spans does
    not grow while the item waits.
  - The work of D grows while the item waits. D edits each `err` function and
    each site that opens with `ok`, and each new one adds a site to change.
- **Problem:** A failed family encode in `build` or `publish` ends its
  `detail.build` span with `status: "ok"`. A failed capture rename ends its
  `output.capture` span with `ok`, and a failed Serve encode ends its
  `detail.build` span with `ok` too.
- **Impact if no action:** A timing trace marks a failed encode or capture as
  a success, while the command reports the correct error. A reader of the
  trace then looks for the failure in the wrong phase.
- **Root question:** How does each timing span report the outcome of its own
  work, also when the span wraps a closure?
- **Options:**
  - **A.** Record the encoder result on both existing `detail.build` spans
    before each closes. Cost: `output.capture` and each later closure span
    keep the gap. Effort: Small.
  - **B.** Let the shared family encoder own the span and record its result
    once. Cost: it adds a `tracing` dependency to `mokly-model`, whose README
    says that it owns pure data contracts, and it covers only the family
    encoder. Effort: Medium.
  - **C.** Add one shared helper that runs a fallible stage inside its span.
    The helper records the status of the span from the `Result` of the
    stage. It gives closure spans what the `err` attribute gives the 24
    instrumented stage functions. Use it for the static `detail.build` span
    and for `output.capture`. Give the Serve `detail.build` function the
    `err` attribute. Cost: a new public helper and a README line in a crate
    that both callers already use, such as `mokly-catalogue`, which already
    depends on `tracing` at `crates/mokly-catalogue/Cargo.toml:26`. It adds
    one more pattern beside the three of the Background and the `err`
    attribute. A later closure span must still use the helper, and a span
    that skips it reports `ok` on a failure. Effort: Medium.
  - **D.** Make the timing reporter fail closed. A stage span then ends with
    `error` unless it records `status = "ok"`, and every stage site records
    `ok` when it succeeds. Effort: Large.
    - The 34 sites of the preset pattern already meet this rule and keep
      their code.
    - D changes the reporter, the 24 `err` sites, the 13 sites with no
      status, and their trace tests. Each `err` function must then record
      `ok` itself at each successful return.
    - D also changes the 4 sites that open with `status = "ok"`:
      `render.inputs.seed`, `watch.action`, `serve.background` and the
      `changes.classify` span of a build without Changes. An `ok`
      at the start counts as a success under D too, so each site must record
      `ok` only after its work succeeds.
    - A record placed too early still reports a failure as `ok`. A missed
      `ok` shows `error` on every successful run, so tests find it at once.
  - **E.** Apply the preset pattern to the three spans. The static
    `detail.build` and `output.capture` spans open with `status = "error"`
    and record `ok` after their work succeeds. The Serve `detail.build`
    function gets the `err` attribute, as the 24 instrumented stage functions
    have. Add a trace test for each span: a failed encode or capture ends it
    with `status: "error"`. The test
    `a_failed_extraction_keeps_the_error_status_and_no_action`, at
    `crates/mokly-cli/src/_tests_/extraction_trace_tests.rs:111`, is the
    model. Cost: a later closure span must still follow the pattern. A span
    that misses its `ok` record shows `error` on every successful run, so the
    pattern fails closed. Effort: Small.
  - **F.** Send an ERROR event inside each of the three spans when its work
    fails, as the background `render.document` span does. Cost: it fails
    open. A later closure span that forgets the event still reports `ok` on
    a failure, which is this defect. Only the background `render.document`
    span relies on the event alone. Effort: Small.
- **Left out:**
  - A definition of `ok` that includes a failed encode: it defeats the status
    field.
  - A move of the 32 MiB and 64 MiB checks out of the encoder: alone, it
    fails the goal. An internal encoder error still closes the span with
    `ok`. For Serve, that is the direction of
    [serve-size-warning-for-reused-families.md](./serve-size-warning-for-reused-families.md).
  - A lint or a test for every stage span: it is a detection fix and a new
    gate, which needs the user. D gives the same protection through the
    default of the reporter.
  - The pattern that opens with `status = "ok"` and records `error` on a
    failure, for the three spans of this item: E is better on every point,
    because a missed record there reports `ok` on a failure.
- **Wider fix:** D, the structural fix: a default that is right. A stage span
  that records no `ok` ends with `error`, so a span that forgets its status
  cannot report `ok` for a failure, whether or not it uses a helper. C, E and
  F each need every span to opt in, so a new span that does not opt in keeps
  the defect. B prevents the gap only for callers of the family encoder.
- **Previous examples:** The `output.capture` span had this gap before the
  family encoder existed, and D fixes it with the encoder spans, as C and E
  also do. Commit `d935e6a66` (#199) brought the preset pattern, for example
  on `review.base-commit`, and most stage spans made with `info_span!` now
  use it. The background `render.document` span closes the gap with its
  ERROR event.
  [serve-scoped-tracing-context.md](./serve-scoped-tracing-context.md)
  records another case where a timing status can miss the result of its
  work. There a status record after a Serve thread hop can miss a scoped
  subscriber. Its cause differs.
- **Related:**
  - [serve-scoped-tracing-context.md](./serve-scoped-tracing-context.md): its
    previous example. That item carries the subscriber across Serve thread
    hops. Both fixes aim at a status that matches the work, and they change
    different code.
  - [serve-size-warning-for-reused-families.md](./serve-size-warning-for-reused-families.md):
    the same function, `EncodedDetails::encode`. Its option C moves the
    warning callback out of that function. C and E here give the function
    the `err` attribute, and D here makes it record `ok` itself. The fixes do
    not conflict.
  - [input-failures-discard-warnings.md](./input-failures-discard-warnings.md):
    the same code, under its option F only. That F adds a second family
    encode before the stage opens. A, C, E and F here must then cover that
    call too. B and D here do not depend on where the encoder runs.
  - [serve-copies-unchanged-family-members.md](./serve-copies-unchanged-family-members.md)
    and [revision-slot-found-by-search.md](./revision-slot-found-by-search.md):
    the same function, `EncodedDetails::encode`. Their fixes change what the
    function returns, not its span. The fixes do not conflict.
  - [changes-detail-revision-copies.md](./changes-detail-revision-copies.md):
    the same span. Its option A counts the Serve `detail.build` spans at
    `crates/mokly-server/src/detail_encoding.rs:25`, whose status the options
    here change. The counts do not depend on the status. The fixes do not
    conflict.
  - [size-warning-subject-and-message.md](./size-warning-subject-and-message.md):
    the same code, the `family` call of
    `crates/mokly-model/src/detail_encoding.rs` and its two callers. Its
    options B to E change the `warn` argument that each caller passes to
    `family`. The options here change how the `detail.build` span of the same
    call reports a failure. The options do not conflict. The change that
    lands second adapts to the first.
  - [ordered-results-helper.md](./ordered-results-helper.md): a weak link, the
    same code. Its option B moves the entry detail job of
    `crates/mokly-static/src/detail_files.rs`, which opens the `detail.build`
    span at line 110, onto a shared stream helper. Neither item waits for the
    other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md):
    the same code. Its option A moves the warning flag that `Encodings::run`
    sets inside the `detail.build` span, at
    `crates/mokly-static/src/detail_files.rs:110-114`, beside the result. The
    change that lands second keeps the other's span or flag. Neither item
    waits for the other.
  - [capture-encode-span-omits-packing.md](./capture-encode-span-omits-packing.md):
    the same cause. Its span `review.capture-encode` records `ok` before the
    packing of the view, work that can fail. D here does not fix that span,
    because an `ok` placed too early still hides a failure. Its option C
    moves the `ok` after the packing. Neither item waits for the other.
  - [ordered-stream-jobs-skip-cancel-check.md](./ordered-stream-jobs-skip-cancel-check.md):
    the same function, `Encodings::run` of
    `crates/mokly-static/src/detail_files.rs`. Its option C removes the
    cancel check there, and the options here change the `detail.build` span
    of the same function. The change that lands second adapts. Neither item
    waits for the other.
  - [mokly-production-expect-rule.md](./mokly-production-expect-rule.md): the
    same code, `crates/mokly-server/src/detail_encoding.rs:47-53`, where a
    missing revision range returns `EncodeError::Slots`. That failure is one
    that the Serve `detail.build` span reports as `ok`. Neither item waits for
    the other.
  - [stage-entries-before-install.md](./stage-entries-before-install.md): the
    same function, `install` at `crates/mokly-static/src/transaction.rs:189-252`,
    which opens the `output.capture` span. The change that lands second
    adapts. Neither item waits for the other.
- **Recommendation:** D. Its default makes each stage span that does not
  record `ok` end with `error`, so no new span can bring this defect back. C
  is not the applied option, because a new closure span that skips its
  helper still reports `ok` on a failure. E is not, because each later
  closure span must still copy the preset pattern, although a missed `ok`
  there fails closed and E costs only Small effort. F is not, because it
  fails open: a later span that forgets its ERROR event reports `ok` on a
  failure.
- **Action:** fix after merge, apply D, because the defect affects only the
  opt-in timing output of a failed encode or capture, and the command still
  reports the correct error.
