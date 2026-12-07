# Document spans count render cache hits

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the check of finding 5 of the second review round
  of branch `calummoore/conductive-projection-skips-proven-base-am13`.
- **Location:** `docs/protocol/mokly-timings.md:48`,
  `crates/mokly-graph/src/session_render.rs:47-58`,
  `crates/mokly-graph/src/session_lookup.rs:32-51` and `:55-76`,
  `crates/mokly-cli/src/serve_trace.rs:72-74`, and
  `crates/mokly-cli/src/serve_trace_fields.rs:146`.
- **Reason:** The branch that found it changes no timing record and no
  protocol row.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Timing record:** a `[mokly:timing]` JSON line of `--debug-timings` on
    standard error. Each span writes a `start` and an `end` record, and some
    spans also write `counts` or `state` records
    (`docs/protocol/mokly-timings.md:20-22`).
  - **Render cache:** the one in-memory cache of composed documents of a
    command, which both sides and the timing layer share
    (`crates/mokly-cli/src/render_runtime.rs:44-50`).
- **Background:**
  - `docs/protocol/mokly-timings.md:48` says that a `render.document` span
    measures "one composed document".
  - `Session::raw` opens the `render.document` span for every read through
    it, also when the render cache answers the read
    (`crates/mokly-graph/src/session_render.rs:47-58`,
    `crates/mokly-graph/src/session_lookup.rs:32-36`). The span records
    `cache_hit` for such a hit, except when the base read of a build takes
    the head composition that its slot holds. In Serve, a render store hit also returns
    without a composition, and it does not set `cache_hit`
    (`session_lookup.rs:38-51` and `:55-76`).
  - No `render.document` record of any command prints `cache_hit`
    (`crates/mokly-cli/src/serve_trace.rs:72-74` prints only the listed
    values, and `serve_trace_fields.rs:146` keeps `cache_hit` apart). Serve
    adds the hits up as `cacheHits` in the `counts` record of
    `serve.background` (`serve_trace.rs:183-189`,
    `docs/protocol/mokly-timings.md:57` and `:131-133`).
  - The former item on parallel before snapshot renders, deleted on
    2026-12-03, said that a read of a base view that the capture does not keep
    renders it again, until the branch
    `calummoore/conductive-projection-skips-proven-base-am13` added the render
    cache condition there.
- **Problem:** A count of `render.document` spans in a build's timing records
  counts render cache hits, and in Serve render store hits, as composed
  documents, and the protocol row says otherwise. On 2026-12-03 the follow-up
  item `input-changes-from-view-comparison.md` first called 11,764 and 5,882
  such spans "document renders".
- **Impact if no action:** A measurement can count a moved or a cached
  composition as a saved one. `plans/follow-ups/core-document-composition-cost.md`
  divides the time of 62,106 `render.document` spans by that count to get
  6.2 ms per document.
- **Root question:** How does a reader of the timing records tell a composed
  document from a read that the render cache or the render store served?
- **Options:**
  - **A.** Change the protocol row to say that the span opens for every read
    through `Session::raw`, also for a cache or a store hit. It changes a
    protocol row, so it needs the user. Effort: Small.
  - **B.** Print `cache_hit` in the `render.document` records of every
    command, set it for a render store hit too, and say so in the protocol
    row. It changes a diagnostic record, which the protocol calls no stable
    API, and a protocol row. Effort: Small.
  - **C.** Open the span only for a composition, and count hits in the
    `render.cache` counts that already exist. The `documents` and `cacheHits`
    counts of `serve.background` then change, and `cacheHits` is always 0.
    The decision at `docs/protocol/mokly-timings.md:134-136` names
    `cacheHits`, and `plans/follow-ups/compact-copies-after-preparation.md`
    reads these counts. Effort: Medium.
- **Left out:** None.
- **Wider fix:** B. Each record then says whether it composed, in every
  command, so a count can leave out the hits.
- **Previous examples:** `plans/follow-ups/core-document-composition-cost.md`,
  which calls 62,106 `render.document` spans documents.
- **Related:**
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its measurement
    counts `render.fragment` spans and `render.cache` hits for this reason.
    Neither item waits for the other.
  - `plans/follow-ups/core-document-composition-cost.md`: its per-document
    cost divides by a span count that includes hits. Neither item waits for
    the other.
  - `plans/follow-ups/kept-head-view-trace-count.md`: the same class, records
    that cannot tell a kept view from a fetched one, and its fix maps a field
    in `serve_trace_fields.rs`, as B does. Neither item waits for the other.
  - `plans/follow-ups/timings-table-omits-capture-stages.md`: the same core
    span table of `docs/protocol/mokly-timings.md`. Its option A adds a row,
    which moves the lines `:131-133` and `:134-136` that this item cites.
    Update them in the same change. Neither item waits for the other.
  - `plans/follow-ups/equal-key-reads-decode-second-copy.md`: a weak link,
    the same field. Its option A lets an equal-key base read take the head
    composition of its slot before the cache lookup, which changes when the
    `cache_hit` field of that `render.document` span is true. Neither item
    waits for the other.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same records
    and page. Its work emits the timing records that Cal chose for the view
    pass on 2026-12-04, with one `render.cache` counts record for the new
    `output.views` span, in which option C here would count hits too. Its
    edits of `docs/protocol/mokly-timings.md` can move the lines that this
    item cites, so update them in the same change. Neither item waits for the
    other.
- **Recommendation:** B. A field that already exists then reaches every
  record, and the protocol row states it.
- **Action:** ask the user, because B and A change a protocol row of the
  timing records, which only the user can approve.
