# PostCSS request order varies between runs

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from the step A review round 2 of PR #228 and the
  step B review round 2 of PR #242.
- **Location:** `crates/mokly-graph/src/workers.rs:239`
  (`ThreadWorkers::stylesheets`), where the render workers bundle the
  stylesheet roots of one preparation in parallel, and
  `crates/mokly-graph/src/graph.rs:198` (`plugin_inputs.extend` in
  `Graph::prepare_generation`), where the merge in root order chooses the
  stylesheet that the protected-file diagnostic names. Option A edits three
  contract pages: `docs/protocol/mokly-sidecar-postcss.md:25` (section
  "Contexts"), `docs/protocol/mokly-imported-styles-postcss.md:22` to line
  24 (section "PostCSS Module"), and
  `docs/protocol/mokly-imported-styles-errors.md:71` (the row of the
  protected-file diagnostic).
- **Reason:** Each choice changes the PostCSS contract or gives back part of
  the parallel gain of PR #228, so the user decides.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **PostCSS context:** one consumer PostCSS child process with its own
    plugin state, used for all stylesheets of one preparation attempt.
  - **Protected-file diagnostic:** the error that names a stylesheet whose
    PostCSS plugin reported a protected local file as a dependency, with the
    text of `PublicDenial::reason` in `crates/mokly-graph/src/public_denial.rs`.
  - **Orchestrator:** the agent that coordinated the performance pull
    requests of 2026-10-27 to 2026-10-29 and answered their decisions for
    the user.
- **Background:**
  - Since PR #228, graph preparation bundles its stylesheet roots in parallel
    on the render workers, in `ThreadWorkers::stylesheets`. The requests of
    one PostCSS context still reach the sidecar one at a time, but their
    order now depends on worker timing.
  - The sidecar keeps cumulative read evidence for each context.
  - On 2026-10-28 the orchestrator made the generation key independent of
    this order: it hashes the output key of each resource in place of its
    input key. It rejected a fixed request order for that key, because the
    order removes much of the parallel gain.
  - The class-map pass is not affected. A head attempt and a base attempt
    send the PostCSS requests of their class maps in root order on the
    caller. For a base attempt with a PostCSS context, that path is
    `ClassMapPath::BaseSerial` in
    `crates/mokly-render/src/bundle_class_maps.rs`.
  - `Graph::prepare_generation` merges the plugin inputs of the roots in
    root order at `crates/mokly-graph/src/graph.rs:198`, so the last root
    that lists a file is the stylesheet that the protected-file diagnostic
    names.
- **Problem:** A plugin that keeps state across the stylesheets of one
  context can emit different CSS between two runs. The protected-file
  diagnostic can name a different stylesheet between runs, because request
  order decides which roots list a local file that a plugin loads late. The
  cumulative module evidence of each result also depends on the order.
- **Impact if no action:** Equal inputs can give different output for such a
  plugin, and a diagnostic can change its text between runs. The output
  checks of `examples/basic` found no difference, because only one of its
  stylesheets uses Tailwind.
- **Root question:** How should Mokly make PostCSS output and diagnostics
  predictable across parallel runs?
- **Options:**
  - **A.** State in the PostCSS contract that the request order within a
    context is not fixed, and that a plugin must not keep state across
    stylesheets. A edits three contract pages. Effort: Small.
    - `docs/protocol/mokly-sidecar-postcss.md:25`, in "Contexts", says that
      the core sends one request of a context at a time. Add that the order
      of these requests is not fixed.
    - `docs/protocol/mokly-imported-styles-postcss.md:22` to line 24, in
      "PostCSS Module", says that the plugins of a context serve every
      stylesheet of that context. Add that a plugin must not keep state
      across these stylesheets.
    - `docs/protocol/mokly-imported-styles-errors.md:71` is the row of the
      protected-file diagnostic. State that it names the last stylesheet in
      root order that lists the file. The code keeps this rule: the merge at
      `crates/mokly-graph/src/graph.rs:198` already runs in root order. A
      stateful plugin can still change which roots list the file, so the
      diagnostic can still name another stylesheet between runs.
  - **B.** Fix the request order of each context: each root waits for its
    turn in root order, and the read inventories still overlap. It gives
    back part of the parallel gain, which the orchestrator rejected for the
    generation key on 2026-10-28 for that reason. PR #228, commit
    `c83beccfc`, measured that gain on `examples/basic`, with 8 cores and 8
    sidecars: the warm `css.bundle` time of the two startup preparations
    went from 1.11 s to 0.85 s and from 1.54 s to 0.81 s. Effort: Medium.
  - **C.** Apply A. Also give each result of a context the evidence of the
    whole context, so that the cumulative module evidence does not depend
    on the order. Effort: Medium.
- **Left out:** A separate PostCSS process for each stylesheet loses shared
  plugin and module evidence.
- **Wider fix:** B. A fixed order removes the class, but it costs the gain.
- **Previous examples:**
  - On 2026-10-28 the orchestrator made the generation key independent of the
    request order, for the same parallel bundling.
  - A case that its own branch fixed before the merge. On 2026-12-03 the
    serial-work change on the branch
    `calummoore/conductive-serial-work-in-base-prepare-m8mn` sent the
    class-map roots of each base attempt of `build` and `publish` through the
    same parallel pass, so their PostCSS requests also took timing order.
    The review of that branch found it. Commit `7701d9834` of the same
    branch restored root order: a base attempt with a PostCSS context
    prepares its class maps one at a time on the caller, as
    `ClassMapPath::BaseSerial`.
- **Related:**
  - `plans/follow-ups/indexed-results-helper.md`: its option C moves
    `ThreadWorkers::stylesheets` onto a shared helper, which must keep the root
    order of the results and the rule that the earliest failure in root order
    returns. B here makes the roots of one context wait in that pass for root
    order.
  - `plans/follow-ups/postcss-turn-order-comment.md`: the same code. The lock
    order of `Turns` in `crates/mokly-render/src/postcss_turns.rs` is the
    request order that this item asks to make predictable. That item corrects
    the comment of `Turns::take`, and B here would replace that order.
  - `plans/follow-ups/class-map-path-chosen-by-caller.md`: the same pass. Its
    option D sends the class maps of every attempt, PostCSS roots included,
    through `RenderWorkers::stylesheets`, whose request order this item asks
    to make predictable.
  - `plans/follow-ups/css-bundling-global-pool.md`: the same code,
    `ThreadWorkers::stylesheets`. Its Background describes the passes that
    bundle stylesheet roots on the render pool, and its Task measures the
    threads of their import loads. B here makes the roots of one context wait
    in that pass for root order.
  - `plans/follow-ups/basic-stylesheet-chain.md`: the same requests. Its
    options C, D, and E change the order of the `processCss` requests of a
    context, which this item asks to make predictable. Its option E also
    splits the plugin state of a context over two children.
  - `plans/follow-ups/stylesheet-cache-across-restarts.md`: the same evidence.
    Its stored record would keep the cumulative read evidence of a context,
    which depends on the request order.
  - `plans/follow-ups/postcss-config-inputs-per-record.md`: the same
    evidence. It cites this item for the order-dependent evidence of a
    context. Its option E moves the configuration inputs of a context into
    the shared context entry, and C here gives each result of a context the
    evidence of the whole context. Both change how context evidence attaches
    to records.
  - `plans/follow-ups/follow-up-text-errors-2026-12-02.md`: it recorded that
    this item did not link back to `basic-stylesheet-chain.md`. The
    serial-work branch added that back link on 2026-12-03, and that item
    states the fix.
  - `plans/follow-ups/graph-preparation-compiles-roots-twice.md`: the same
    request order. Its option B changes the order in which graph preparation
    asks for roots, and its options C, D, and E hand graph preparation bundles
    that the class-map pass compiled in its own order. Neither item waits for
    the other.
- **Recommendation:** A. It keeps the parallel gain and turns the
  open behaviour into a stated rule. B best protects output equality for a
  stateful plugin.
- **Action:** ask the user, because A adds a rule to the PostCSS contract that
  no recorded user decision covers.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/ee7d8ea739bd103aacd001f8e75e5aa144929348/plans/stylesheet-bundle-performance.md?plain=1#L632).
