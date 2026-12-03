# Entry changes move every JavaScript key

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-skip-base-renders-research-u6oz`, item 2 of its
  research report. The performance orchestrator holds it until Cal answers
  his item 25.
- **Location:** `crates/mokly-graph/src/routing_inputs.rs:30-33` and
  `crates/mokly-graph/src/routing_records.rs:38-47`.
- **Reason:** Its fix depends on the answer to
  `plans/follow-ups/equal-key-base-views-render.md`, which waits for the
  user.

- **Terms:**
  - **Document key:** the input hash of one view, computed before any render
    in `crates/mokly-graph/src/planning.rs:146-202`.
  - **Routing key:** the part of a document key that covers the catalogue
    routes that a view's links can reach, from
    `crates/mokly-graph/src/routing_inputs.rs`.
  - **Opaque view:** a view whose links the core cannot see before the
    render, because a sidecar renders a definition of it.
  - **Composition:** what the core keeps for one rendered view, including its
    logical link records, the links that the render named
    (`crates/mokly-html/src/composition.rs:42-55` and `:54`).
  - **Substitution:** a pull request build takes the head composition for a
    base view instead of rendering the base view, as option B of
    `plans/follow-ups/equal-key-base-views-render.md` proposes.
- **Background:**
  - `routing_inputs::key` marks a view opaque when the view's definition or
    one of its components has no HTML template
    (`crates/mokly-graph/src/routing_inputs.rs:30-33`). So every JavaScript
    view is opaque, and so is an HTML view that renders a JavaScript
    component.
  - For an opaque view, `RoutingRecords::key` covers the records of every
    catalogue route: path, kind, colour schemes, and the first step of a use
    case (`crates/mokly-graph/src/routing_records.rs:38-47` and `:50-79`).
  - So adding, deleting, or renaming one entry, or changing one entry's
    colour schemes, moves the document key of every opaque view. The view's
    output changes only when one of its links names that route.
  - Measured on 2026-12-03: in the last 150 merged pull requests of the
    Conductive repository, a large Mokly catalogue, 26 add, delete, or
    rename an entry file under `docs/mockups/src/entries`.
  - The link markers of a sidecar fragment carry only the `MockLink asChild`
    targets (`crates/mokly-render/src/fragments.rs:141`). Plain `mock:` links
    stay in the HTML until the composition records them.
  - A one-shot build starts the base runtime with its own empty stores
    (`crates/mokly-render/src/runtime.rs:168-193`), so a fact that a head
    render records does not reach the base keys today.
- **Problem:** Every skip of base renders that depends on the document key,
  options A, B, C, and E of `plans/follow-ups/equal-key-base-views-render.md`,
  skips no base render of an opaque view on a pull request that adds,
  removes, or renames an entry.
- **Impact if no action:** About one Conductive pull request in six gets no
  gain from options A, B, C, or E of
  `plans/follow-ups/equal-key-base-views-render.md`.
- **Root question:** How should a pull request that adds, removes, or renames
  an entry still skip the base renders whose output did not change?
- **Options:**
  - **A.** Keep the whole route inventory in the routing key. Such a pull
    request keeps every base render of an opaque view. Effort: Small.
  - **B.** Check at substitution time. Keep the document key and its contract
    unchanged. Beside it, compute a second key without the routing part, for
    the substitution check only. Substitute a view whose second keys are
    equal when the logical link targets of its head composition have equal
    routing records on both sides. It works only with option B or C of
    `plans/follow-ups/equal-key-base-views-render.md`, and it changes the
    pages of that option: `docs/protocol/mokly-comparison.md` (Sides),
    `docs/protocol/mokly-comparison-serving.md`,
    `docs/protocol/mokly-comparison-capture.md`,
    `docs/protocol/mokly-base-preparation.md`,
    `docs/protocol/mokly-runtime.md`, and
    `docs/protocol/mokly-review-timings.md`. Effort: Medium.
  - **C.** Key on observed link targets. Each render records the link targets
    that it resolves, from the logical link records of its composition, not
    only from the `MockLink asChild` markers. A one-shot build hands the head
    records to the base. The base key adds a target record only when it
    differs from the head's record, as
    `crates/mokly-graph/src/planning.rs:191-201` does for observed files. It
    changes the key contract in `docs/protocol/mokly-watch.md` and
    `docs/protocol/mokly-rendering.md`, and the watch behaviour of Serve.
    Effort: Large.
  - **D.** Option D of `plans/follow-ups/equal-key-base-views-render.md`:
    share sidecar fragments by a key that holds no routing records, and
    compose each base document with the base routes. It keeps one base
    composition for each view, 6.2 ms per document on Conductive as
    `plans/follow-ups/core-document-composition-cost.md` measured, and it
    needs the head fragment when the base composes. Effort: Large.
- **Left out:** Author-declared link targets, because B and C are better on
  every point: they need no author work and cannot miss a target.
- **Wider fix:** C. It keeps one key that covers what the render read, in
  every command.
- **Previous examples:** The observed-file part of the document key
  (`crates/mokly-graph/src/planning.rs:191-201`) already keys a view on what
  an earlier render of the same recipe read.
  `plans/follow-ups/stylesheet-key-unread-settings.md` records the same class:
  a key that holds inputs its producer does not read.
- **Related:**
  - `plans/follow-ups/equal-key-base-views-render.md`: this item waits for
    its answer. Its option D covers this item by itself.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: its byte
    identity proof covers the moved-key views with equal output that an entry
    change creates, but it keeps the first base render of each view. Neither
    item waits for the other.
- **Recommendation:** B. It reaches these pull requests at Medium cost and
  keeps the document key and its contract unchanged, once option B of
  `plans/follow-ups/equal-key-base-views-render.md` is chosen. C best
  protects the class.
- **Action:** ask the user, because the fix depends on the answer to
  `plans/follow-ups/equal-key-base-views-render.md`.
