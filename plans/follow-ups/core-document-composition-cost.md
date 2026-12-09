# The core spends a sixth of each document

- **Severity:** Low. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from option E of decision 1 of the plan of branch
  `calummoore/conductive-cheaper-sidecar-renders-63nf`. That branch made
  each sidecar render cheaper. The core composition was outside its task.
- **Location:** `crates/mokly-graph/src/document_composition.rs`, `document`,
  the composition of one document. `crates/mokly-html/src/normalization.rs:100`,
  the re-parse of the composed document.
- **Reason:** The work of that branch was the sidecar render, so a change of
  the core composition needs its own scope decision.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Document composition:** the core's work for one view after the
    sidecar render: it parses the fragment, grafts it into the document,
    assembles the styles, normalizes the tree, and serializes it.
  - **Normalization:** `reparse` in `crates/mokly-html/src/normalization.rs`.
    It serializes the annotated document, parses it again as a browser
    would, and restores the regions. Mokly uses that re-parsed tree, as
    `docs/protocol/mokly-html-screens.md` requires.
- **Background:**
  - Measured on 2026-12-02 on Conductive PR #709 (`fa86dd8b1`, 13,736 views)
    with the release core of `main` (`4e81a03a1`), on a 4 vCPU machine.
  - A `--debug-timings` build took 1,206 s. Its 62,106 documents took
    2,461.6 s in `render.document`, and its 42,222 sidecar renders 2,075.2 s
    in `render.fragment`. So the core's own composition took about 386 s,
    6.2 ms per document, 16% of the document time. The sidecar's own work
    was 72%, and the transfer and the queue 13%.
  - A system-wide `perf` sample of a whole build gave the core 19% of the
    CPU of the build, 651 CPU-seconds. Its four render threads used 450 of
    them. Allocation used 31% of the core CPU, the kernel 12%, `memcpy` 12%,
    CSS parsing 9%, HTML parsing and composition 9%, and JSON 5%. The
    sample had no call stacks, so it does not split the allocation by
    caller.
  - The sidecar renders became about twice as cheap on branch
    `calummoore/conductive-cheaper-sidecar-renders-63nf`. So the core's share
    of each document grows.
- **Problem:** The core composition takes a sixth of each document's time,
  and a third of the core CPU goes to allocation. No profile with call
  stacks shows which steps cause it.
- **Impact if no action:** The core composition stays a fixed cost of each
  view in every phase that renders.
- **Root question:** How does the core compose each document with less CPU
  and the same output?
- **Options:**
  - **A.** Profile the core with call stacks, for example a build with frame
    pointers under `perf record -g`, and record the hot steps before a
    change. Effort: Medium.
  - **B.** A, then remove the largest allocation and copy hot spots of the
    composition with the same output. Effort: Large.
  - **C.** Change nothing. Effort: Small.
- **Left out:** One parse fewer in the normalization: Mokly uses the
  re-parsed browser tree by requirement, so the parse stays.
- **Wider fix:** None. This is a cost, not a defect class.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/render-document-span-counts-cache-hits.md`: a count of
    `render.document` spans includes render cache hits, so the per-document
    cost here divides by more reads than compositions. Neither item waits for
    the other.
  - `plans/follow-ups/storybook-merge-small-costs.md`: the same core work for
    each document. It records two core costs that #664 added after the
    profile here ran: a second UTF-8 check of each successful sidecar reply
    that the typed decoder `decode` in `crates/mokly-sidecar/src/wire.rs`
    reads, and the asset token search of each
    composed document. Neither item waits for the other.
  - `plans/follow-ups/plaintext-parser-point.md`: the same function. Its option B serializes first with all text escaped and adds a parse to `normalization::reparse`, which raises the cost that this item measures. Neither item waits for the other.
- **Recommendation:** A. A profile with call stacks is cheap and shows
  whether a change of the core pays.
- **Action:** ask the user, because the work is outside the task of the
  branch that found it, and only the user sets its scope.
