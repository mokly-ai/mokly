# Three follow-up items miss the stylesheet closure read

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from rounds 1 and 2 of the review of the branch
  `calummoore/conductive-recover-the-storybook-merge-s-7o3q`, their finding
  checks, and the fresh checks of its follow-up item fixes: problems outside
  the scope.
- **Location:** These items under `plans/follow-ups/`, at the lines that
  **Background** names:
  - `graph-preparation-compiles-roots-twice.md:16-34`, `:69-74`, `:137-140`,
    and `:180-204`.
  - `vite-renderer-pruning-css-modules.md:7-9`, `:42-57`, `:68-88`,
    `:92-116`, `:124`, and `:155`.
  - `css-bundling-global-pool.md:7-15`, `:82-97`, and `:163-164`.
- **Reason:** The texts predate the branch that found them, or a merge before
  that branch made them wrong, and its review keeps such problems for a
  separate branch.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item that names a
    place in a file.
  - **Class-map pass:** `bundle_styles::prepare` in
    `crates/mokly-render/src/bundle_styles.rs`, which compiles the stylesheet
    roots of a side for their CSS Module class names.
  - **Graph preparation:** the `graph` method and the `graph.prepare` call in
    `crates/mokly-render/src/graph.rs`, which build the render graph of a side
    after the class-map pass.
  - **Closure read:** the compile of a renderer root or a Storybook preview
    root that `prepare_roots` makes through `closure_bundle`. Later roots drop
    the files of its result.
  - **Vite adapter:** the optional compile path that transforms stylesheets
    through the project's own Vite setup.
- **Background:**
  - Each entry names an item, the text that is wrong, and the fact that holds.
    The line numbers hold on 2026-12-03, at the head of the branch above.
  - A file name that ends in `.md` and has no directory is an item under
    `plans/follow-ups/`. A pointer that starts with a colon is in the file of
    the pointer before it.
  - `graph-preparation-compiles-roots-twice.md`, the readers of graph
    preparation:
    - Lines 69 to 74 name two readers of the stylesheet attempt, the
      `CachedStylesheets` of the side: the root jobs, and `local_input_digest`
      under the Vite adapter.
    - They leave out the closure read. `prepare_roots`, at
      `crates/mokly-render/src/graph.rs:228-240`, reads each renderer and
      preview root before the root jobs, under any adapter.
    - By then the class-map pass has filled the stores of the attempt. So
      `closure_bundle`, at
      `crates/mokly-render/src/stylesheet_class_maps.rs:59-77`, calls
      `CachedStylesheets::bundle`, which compiles a root that the stores lost.
    - Option D, at lines 180 to 204, says that D must serve both readers under
      the Vite adapter. The closure read takes its roots first under any
      adapter, so D must serve that read too.
  - The same item, the hand-off of option D:
    - The branch above added `ClosureCompilations`, at
      `crates/mokly-render/src/stylesheet_closures.rs:9-61`. It keeps
      compilations by root key under a byte charge.
    - `CachedStylesheets::bundle` takes a kept compilation on a miss, at
      `crates/mokly-render/src/stylesheet_cache.rs:196-200`.
      `CachedStylesheets::commit` drops the kept compilation of its key, at
      `crates/mokly-render/src/stylesheet_commit.rs:27`.
    - D could reuse that type for its hand-off. D must then keep each bundle
      past `commit` of the class-map pass.
    - The cap of that type is the byte limit of the attempt's stores, 64 MiB
      by default. `docs/architecture/memory-bounds.md:13-18` records that
      bound.
    - So with that cap the type keeps about as many bundles as one store keeps
      records, not the 632 roots of one side. D still needs the new bound that
      it names.
    - The bullet on a new memory owner, at lines 137 to 140, does not name
      this owner.
    - The **Location** of the item lacks four of these places:
      `crates/mokly-render/src/graph.rs:228-240`,
      `crates/mokly-render/src/stylesheet_class_maps.rs:59-77`,
      `crates/mokly-render/src/stylesheet_closures.rs:9-61`, and
      `docs/architecture/memory-bounds.md:13-18`.
  - `vite-renderer-pruning-css-modules.md`, a case that #664 fixed:
    - Its **Problem**, at lines 69 to 76, says that Mokly prunes a CSS Module
      that the renderer's plain CSS reaches with `@import`.
    - Since #664 on 2026-12-03, `stylesheet_closure` keeps a CSS Module in the
      renderer's closure only when the renderer's bundle has a class map for
      its path, at `crates/mokly-render/src/bundle_style_roots.rs:92-94`.
    - A Vite bundle has a class map only for a top-level CSS Module of its
      root, at `crates/mokly-css/src/vite.rs:91-100`. So an entry keeps a CSS
      Module that the renderer reaches only through `@import`.
    - `docs/protocol/mokly-vite-adapter-styles.md:67-71`
      ([Imports Inside Stylesheets](../../docs/protocol/mokly-vite-adapter-styles.md#imports-inside-stylesheets):
      "Mokly removes each renderer stylesheet only from ..."),
      `docs/guides/authoring/styles.md:43-46`, and
      `docs/guides/authoring/vite.md:215-218` state this rule. The test at
      `tests/storybook_preview_module_styles.test.ts:103` covers it for a
      Storybook preview.
    - So the change of option A is in force. The cost of A names the cases
      that remain.
    - The Less `(reference)` case and the Sass `@use ... with (...)` case of
      the Problem remain for a file that is not a CSS Module.
      `vite::css_module`, at `crates/mokly-css/src/vite.rs:49-54`, also
      counts a file such as `theme.module.less` as a CSS Module, and the rule
      above keeps it.
    - The **Screenshot** and the **Impact** still describe the fixed case.
  - The same item, the reason of option B:
    - Lines 109 to 112 say that B deletes the closure compile, because
      `stylesheets::scan_roots` already removes the renderer's
      JavaScript-imported stylesheets.
    - `scan_roots`, at `crates/mokly-render/src/stylesheets.rs:132-169`, keeps
      every stylesheet of each root. `prepare_roots` removes the renderer's
      closure from the later roots, at
      `crates/mokly-render/src/bundle_style_roots.rs:52-55`.
    - So B must take the renderer's JavaScript-imported stylesheets from
      another source before it deletes that compile. The `stylesheets` list of
      the renderer root holds them.
  - The same item, line pointers that miss their target. Each arrow leads from
    the pointer, as the item writes it, to the target that holds:
    - `crates/mokly-render/src/bundle_styles.rs:76`, at line 8, and `:77` to
      line 90, at line 110 → the closure compile, `stylesheet_closure` at
      `crates/mokly-render/src/bundle_style_roots.rs:79-96`, with its call at
      `:66-73`.
    - `crates/mokly-render/src/bundle_styles.rs:87`, at line 43 → the pruning
      at `crates/mokly-render/src/bundle_style_roots.rs:52-55`, from the
      closure that `:88-94` builds. Under the Vite adapter, `:89-91` adds the
      reported dependencies.
    - `crates/mokly-render/src/bundle_styles.rs:128`, at line 9, and `:128` to
      line 148, at line 155 → the class map fallback, `fill_uncovered` at
      `crates/mokly-render/src/bundle_styles.rs:199-232`.
    - `crates/mokly-render/src/stylesheets.rs:173` to line 192, at line 49 →
      `scan_roots` at `crates/mokly-render/src/stylesheets.rs:132-169`.
    - `crates/mokly-css/src/vite.rs:99`, at lines 7 and 44 → the dependency
      map at `crates/mokly-css/src/vite.rs:106-111`.
      `crates/mokly-css/src/vite.rs:89` to line 93, at line 114 → the class
      map at `crates/mokly-css/src/vite.rs:91-95`.
    - `packages/mokly/src/sidecar/vite-css-transform.ts:92`, at line 45 → the
      dependency set at `packages/mokly/src/sidecar/vite-css-transform.ts:98-123`.
    - `packages/mokly/src/sidecar/vite-css-hooks.ts:57` to line 66, at line
      124 → the stylesheet resolver at
      `packages/mokly/src/sidecar/vite-css-hooks.ts:57-72`, which records each
      read at line 70.
    - `crates/mokly-render/src/graph.rs:227`, at line 76 → `prepare_roots` at
      `crates/mokly-render/src/graph.rs:228`.
    - `tests/vite_stylesheets.test.ts:68`, at line 87 → the renderer test at
      `tests/vite_stylesheets.test.ts:119`. `:87`, at line 104 → the assertion
      that B reverses, at `tests/vite_stylesheets.test.ts:138`.
    - `docs/protocol/mokly-rendering.md:135`, at line 54 → the order of the
      renderer and entry links at
      `docs/protocol/mokly-renderer-stylesheets.md:24-28`
      ([Stylesheet List](../../docs/protocol/mokly-renderer-stylesheets.md#stylesheet-list):
      "The bundled stylesheet of the renderer of ...") and
      `:33-34`
      ([Stylesheet List](../../docs/protocol/mokly-renderer-stylesheets.md#stylesheet-list):
      "The entry's bundled stylesheet, when the entry ...").
    - `docs/protocol/mokly-imported-styles.md:72`, at line 55 → the list of
      delivery roots at `docs/protocol/mokly-imported-styles.md:105-119`
      ([Roots, Collection And Deduplication](../../docs/protocol/mokly-imported-styles.md#roots-collection-and-deduplication):
      "The delivery roots are each configured or ...").
      `:94`, at line 57 → "nothing is pruned by selector or by emitted text"
      at `docs/protocol/mokly-imported-styles.md:148-149`
      ([Roots, Collection And Deduplication](../../docs/protocol/mokly-imported-styles.md#roots-collection-and-deduplication):
      "Before a preview root or an entry ...").
    - `docs/guides/authoring/styles.md:59`, at line 50 → "The class names
      match the delivered CSS" at `docs/guides/authoring/styles.md:89-90`.
    - `docs/guides/authoring/vite.md:102` to line 105, at line 108 → the
      pruning text at `docs/guides/authoring/vite.md:208-213`.
  - `css-bundling-global-pool.md`, the direct compile calls:
    - Lines 82 to 91 name two call sites that compile outside
      `RenderWorkers::stylesheets`. One is the class-map pass, at
      `crates/mokly-render/src/bundle_styles.rs:178` and line 225. The other
      is stylesheet resource evaluation.
    - Three more direct calls compile on the calling thread:
      - The closure read, `closure_bundle` at
        `crates/mokly-render/src/stylesheet_class_maps.rs:59-77`.
        `prepare_roots` calls it through `stylesheet_closure`, at
        `crates/mokly-render/src/bundle_style_roots.rs:84`.
      - The class-map pass calls `prepare_roots` at
        `crates/mokly-render/src/bundle_styles.rs:145`, and graph preparation
        calls it at `crates/mokly-render/src/graph.rs:228`.
      - Under the Vite adapter, the class-map pass bundles each root at
        `crates/mokly-render/src/bundle_styles.rs:171`.
      - Under the Vite adapter, graph preparation bundles each local root in
        `local_input_digest`, at `crates/mokly-render/src/bundle_styles.rs:123`,
        which `crates/mokly-render/src/graph.rs:153` calls.
    - The Vite path also runs the `lightningcss` bundler. `vite::bundle` ends
      in `Preparation::finish`, which calls `delivery::bundle` at
      `crates/mokly-css/src/compiler.rs:111`.
    - Step 5 of the **Task**, at lines 163 to 164, traces only the bundles of
      `class_maps` and of stylesheet resource evaluation. The **Location**
      names none of the three calls.
  - The same item, the batch rule:
    - Lines 92 to 97 say that `class_maps` compiles up to four roots at once
      "when the stylesheet store is empty".
    - `ClassMapCompiler::class_maps`, at
      `crates/mokly-render/src/stylesheet_class_maps.rs:27-54`, runs the batch
      only when all of these hold:
      - The worker count is at least two. It is the smallest of the available
        parallelism, four, and the root count.
      - The shared store and the local store of the attempt are empty, and no
        head store is alive.
      - Each root has its own key.
      - The compiler gives a plain-CSS fork for each root. A PostCSS or a Vite
        attempt gives none, at
        `crates/mokly-render/src/stylesheet_compiler.rs:51-53` and `:76-79`.
- **Problem:** Three items describe the stylesheet preparation as it was
  before #664 added the closure read, and their line pointers miss their
  targets. Two facts can mislead a decision. The graph item misses a reader of
  its hand-off, and the Vite item asks about a case that #664 fixed.
- **Impact if no action:** A later branch can design a hand-off that misses a
  reader, ask the user about a fixed case, trace too few compile calls, or open
  the wrong code.
- **Root question:** How do these items give true facts and pointers again, at
  the head of the branch that fixes them?
- **Options:**
  - **A.** Correct only the facts that can mislead a decision or a fix, and
    leave the line pointers. Cost: readers still open wrong lines. Effort:
    Small. The facts:
    - The closure read and the reuse of `ClosureCompilations` in the graph
      item.
    - The fixed case and the reason of B in the Vite item.
    - The direct calls and the batch rule in the CSS bundling item.
  - **B.** Correct every problem that **Background** lists, at the head of the
    fixing branch. Read each target again, name its symbol or rule beside each
    pointer, and add each missing **Location** entry. Cost: lines can drift
    again. Effort: Small.
  - **C.** Do B, but point to each protocol rule with a section link and the
    opening words of the rule. Cost: it waits for the answer of
    `follow-up-protocol-pointers-by-section.md`. Effort: Small.
- **Left out:**
  - Change nothing until a branch works on each item. The user decides the
    open items from their text, so it fails the goal.
  - A test or a lint over item text. The `testing` skill gives plans no test
    apart from the link check, and a new gate needs the user.
- **Wider fix:** None in this item. The open class fixes are option B of
  `follow-up-copies-of-changed-protocol-sections.md`, option C of
  `follow-up-checks-miss-claim-conditions.md`, and option E of
  `follow-up-protocol-pointers-by-section.md`, all in the shared skills. For
  line pointers into code, no open item proposes a rule. The `documentation`
  skill asks only for a search of `plans/` when a change removes or renames a
  name.
- **Previous examples:**
  - [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md),
    [follow-up-text-errors-2026-12-01.md](./follow-up-text-errors-2026-12-01.md),
    and
    [follow-up-text-errors-2026-12-02.md](./follow-up-text-errors-2026-12-02.md)
    hold earlier sets of errors in follow-up items.
  - [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md)
    and [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md)
    hold stale facts and line pointers of other items.
- **Related:**
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md):
    the same class and fix. It covers seventeen items, this item among them:
    its option B also corrects the sentence on a rule for code pointers at
    lines 235 to 236 here. One branch can fix both, and neither item waits
    for the other.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    a shared wider fix. `vite-renderer-pruning-css-modules.md` names the
    section "Imports Inside Stylesheets" of
    `docs/protocol/mokly-vite-adapter-styles.md`, whose CSS Module rule its
    **Problem** contradicts. Option B there lists such items at each change of
    a section.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same cause. Its sixth kind of condition is each reader of a read that
    an option replaces, and option D of the graph item misses the closure
    read.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    options that interact. Its option D proposes that an item points to a doc
    rule by a section link and the opening words of the rule, and its option E
    applies D. C here takes that form, for example for the pointers of the
    Vite item into `docs/protocol/mokly-imported-styles.md`.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md): the same class
    and fix, for other items. Both re-anchor pointers onto
    `crates/mokly-render/src/bundle_style_roots.rs` and
    `packages/mokly/src/sidecar/vite-css-transform.ts`. That item gives its
    targets at commit `5d195856c`. One branch can fix both, and neither item
    waits for the other.
  - [closure-root-compiles-twice-in-batch.md](./closure-root-compiles-twice-in-batch.md):
    a weak link, the same code. Its option A lets the class-map batch commit
    the kept compilations of `ClosureCompilations`. B here records in the
    graph item that option D there could reuse that type, which `commit`
    empties for each key that it commits. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class.
    Its options add upkeep rules to the shared `plans` skill, so that fewer
    items need such a fix by hand. Neither item waits for the other.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md): a
    weaker link of the same class. Its option B adds a rule that keeps the
    fields of an item true when a change adds facts to it. Neither item waits
    for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class, for other items, and neither item waits for the other.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    the same item. Both items hold pointers in
    `graph-preparation-compiles-roots-twice.md`, at other lines. One branch
    can read that item once, and neither item waits for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    a rule for code pointers, which the **Wider fix** here says that no item
    proposes. `follow-up-text-errors-2026-12-03.md` corrects that sentence.
    Neither item waits for the other.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md):
    the same class. Its option B asks an item that covers every place of a
    code pattern to give the pattern and the command that lists the places.
    The graph item here misses a reader that #664 added. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same class, stale facts in other items. Neither item waits for the other.
- **Recommendation:** B. One pass corrects each fact that a decision or a fix
  of these items reads, with no answer needed. Apply C when the user first
  chooses option B or E of `follow-up-protocol-pointers-by-section.md`.
- **Action:** fix after merge, apply B, because the texts predate the branch
  that found them, or a merge before that branch made them wrong.
