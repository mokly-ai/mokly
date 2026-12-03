# Sidecar renders still repeat work with equal bytes

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from options C and D of decision 1 of the plan of
  branch `calummoore/conductive-cheaper-sidecar-renders-63nf`. On 2026-12-02
  Cal chose option B for that branch and asked for C and D as later gains.
- **Location:**
  - `packages/mokly/src/sidecar/markup-records.ts:33`, `add`, which parses
    each generated marker comment with parse5.
  - `packages/mokly/src/authoring/usage.ts:15`, `invocationSource`, which
    resolves the same file name again for each component instance.
  - `packages/mokly/src/sidecar/json.ts:2`, `jsonText`, the response
    encoder, and `packages/mokly/src/sidecar/transport.ts:8`, `frames`, the
    request decoder.
  - `packages/mokly/src/authoring/components.ts:21` and
    `packages/mokly/src/sidecar/styles.ts:124`, the React elements that Mokly
    adds for each component instance and slot.
- **Reason:** Each part keeps the bytes and the contracts, but each needs its
  own proof builds, and the official check of the branch above measured its
  option B alone.

- **Source:** Design.
- **Category:** Performance.
- **Terms:**
  - **Sidecar:** the Node process under `packages/mokly/src/sidecar` that
    bundles, evaluates, and renders the JavaScript entries.
  - **Replay:** a run of recorded render requests of one Conductive sidecar
    in one process, which times each render and hashes each response frame.
  - **Owner stack:** the `Error` stack that React's development build
    captures for an element. It captures one only for the first 10,000
    elements in each second.
- **Background:**
  - Measured on 2026-12-02 on Conductive PR #709 (`fa86dd8b1`) after option
    B: a one-pass splice, one props digest for each instance, and pooled
    boundary tokens.
  - A replay of 500 recorded screen renders took 10.4 s of busy CPU. Of
    that, the response encoding took 0.8 s, Mokly's own React elements about
    0.5 s, the parse5 parse of each generated marker comment 0.2 s, and the
    invocation sources 0.1 s. The parse5 tree of the whole fragment took
    1.1 s, prop validation 0.4 s, and garbage collection 0.7 s.
  - The generated marker comments have a strict form, such as
    `mokly-instance:start id="r-3" path="…" instance="…" props="…"`. Only a
    slot name is escaped with entities.
  - React captures an owner stack only for the first 10,000 elements in each
    second, so fewer Mokly elements save less than their profile share.
- **Problem:** Each render still parses each of its own marker comments,
  resolves the same file names again, encodes its response with a general
  recursive encoder, and creates React elements that some catalogues do not
  need, such as a style `Scope` element without a style adapter.
- **Impact if no action:** About 15% of the busy CPU of each sidecar stays on
  work that does not change the output.
- **Root question:** Which further work can leave each sidecar render with
  the same bytes and the same contracts?
- **Options:**
  - **A.** A strict reader for the attributes of the generated marker
    comments, with parse5 for any text outside the strict form, and one
    invocation-source result for each file in a render. About 3% of the busy
    CPU. Effort: Medium.
  - **B.** A faster response encoder and request decoder with the same
    bytes, and no style `Scope` element when the generation has no style
    adapter. About 10% of the busy CPU, less for the elements because of the
    owner-stack limit. Effort: Medium.
  - **C.** A and B. Effort: Medium.
  - **D.** Change nothing. Effort: Small.
- **Left out:** A memo across renders and a move of the marker checks into
  the core: they keep state across renders or change a contract, so
  `plans/follow-ups/sidecar-render-memos.md` and
  `plans/follow-ups/render-checks-in-core.md` hold them.
- **Wider fix:** None. Each part is a cost, not a defect class.
- **Previous examples:** The splice of `finishMarkup` before the branch
  above. Branch `calummoore/mokly-sidecar-bundle-tail-mge9` made the response
  encoder faster with the same bytes on 2026-11-21.
- **Related:** `plans/follow-ups/sidecar-render-memos.md` and
  `plans/follow-ups/render-checks-in-core.md` hold the other later gains of
  the same plan.
  `plans/follow-ups/builds-write-source-paths-readers-reject.md`: the same
  function. `invocationSource` holds the sidecar's copy of the path rule
  for source paths, and option C of that item lets a colon pass it. The
  result that A here keeps for each file then follows the new rule. No
  option of either item depends on the other.
- **Recommendation:** C, with each part proven by a replay with equal
  response frames and a byte comparison of a full Conductive build.
- **Action:** fix after merge, apply C, because each part needs its own
  proof builds and gives a few percent at most.
