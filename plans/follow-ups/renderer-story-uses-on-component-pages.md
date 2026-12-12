# Renderer story uses break component root ranges

- **Severity:** High. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review finding 43, with the problem outside the scope that its check found.
- **Location:** `packages/mokly/src/sidecar/component-output.ts:14-44`, the `componentOutput` and `ensureComponentOutput` functions, `packages/mokly/src/sidecar/render-markup.ts:67`, in the `renderMarkup` function, `packages/mokly/src/authoring/usage.ts:31-55`, the `instancePlacement` function, `packages/mokly/src/authoring/components.ts:51`, in the `Component` function of `componentWrapper`, `crates/mokly-html/src/component_root.rs:49-62`, in the `check` function, `crates/mokly-model/src/usage_references.rs:156-161` and `:163-165`, in the `validate` function, `packages/frame/src/probe/ranges.ts:78-83`, in the `documentRanges` function, and `docs/protocol/mokly-component-usage-records.md`, section "Root Output Boundary".
- **Reason:** The recommended option changes the protocol rule that the uses in a configured renderer record, and no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Configured renderer:** the module that the `renderer` configuration
    field names. It wraps every React screen and component render, and it
    can add content around the output.
  - **Component page:** a view of a component entry. It compares the own
    render of the component.
  - **Root range:** the range `r-0` around only the own output of the
    component on a component page. It has no marker in the served page.
- **Background:**
  - Mokly compiles the configured renderer like other repository code, so its
    JSX records story component uses.
  - The section "Root Output Boundary" of
    `docs/protocol/mokly-component-usage-records.md` puts the wrappers of the
    renderer outside the root range. Each other range names the root as its
    parent.
  - The core, at `crates/mokly-html/src/component_root.rs:49-62`, in the
    `check` function, rejects a root inside an instance or slot range, or
    after one, at line 55. It accepts a range after the root.
  - Two readers require each later range inside the root on a component page:
    - the Rust usage reader, at
      `crates/mokly-model/src/usage_references.rs:156-161` and `:163-165`, in the
      `validate` function.
    - the frame probe of Browse, at `packages/frame/src/probe/ranges.ts:78-83`,
      in the `documentRanges` function.
  - A render can drop the output placement, such as when Suspense shows a
    fallback. The sidecar then puts an empty root at the start of the HTML.
    See `component-output.ts:33-44`, the `ensureComponentOutput` function.
    The `renderMarkup` function calls it at `render-markup.ts:67`.
  - Story component uses and `defineComponent` wrappers both record their
    placement through `instancePlacement`, at
    `packages/mokly/src/authoring/usage.ts:31-55`.
  - On 2026-11-30 the user chose to decide every open follow-up item after
    the Storybook branch `calummoore/mokly-storybook-integration` merged into
    `main`. That branch merged on 2026-12-03 as `e7631becf` (#664), so that
    wait is over.
- **Problem:**
  - A registered banner that the renderer renders before the component
    output makes the core reject the view with
    `component output must form root range r-0 outside instance and slot ranges`.
  - A registered Suspense fallback stays after the empty root range. The Rust
    usage reader rejects its sibling range as invalid, and Browse inspection
    fails with `invalid-boundary`.
  - A use that the renderer renders around the output puts the root inside a
    slot range and an instance range. The core rejects that too. An example
    is `<Box>{node}</Box>` with a story `Box`.
  - A `defineComponent` wrapper that the renderer renders around the output
    records an instance outside the root, at
    `packages/mokly/src/authoring/components.ts:51`, in the `Component`
    function of `componentWrapper`. The base branch has this problem too.
- **Impact if no action:** Adding stories for a component that a renderer
  renders can break component pages that were valid. A fallback can also
  give usage records that the Rust usage reader rejects.
- **Root question:** What does a component page record for the renderer uses
  before, after, or around its root, when every reader requires each range
  inside the root?
- **Options:**
  - **A.** On component pages, record uses only in the own output of the
    component. Renderer content still renders, but its uses drop out of the
    usage and comparison records. Effort: Small.
  - **B.** Keep `r-0` for the root wherever it is. Allow renderer ranges
    outside it, and use the same parent and order rules in the writer and the
    readers. Update the ordering contract, and cover both a banner and a
    fallback. Effort: Medium.
  - **C.** Number every range in physical order, and find the root by its
    `root` target. This changes the published guarantee that the root is
    `r-0`. Effort: Large.
  - **D.** Record renderer uses in every position. The root names an
    enclosing renderer range as its parent. The page gets a served root
    marker or a looser probe check, and four protocol pages change. This
    needs a format version raise. Effort: Large.
  - **E.** Do A for every range recorder. The output placement opens one
    recording scope on component renders, and instance placements and
    supplied slots record nothing outside it. State the rule. Test a banner
    before, a use after, a wrapper around, and a registered fallback, on both
    compile paths. Effort: Small.
- **Left out:**
  - Wrap the whole result of the renderer in the root. The component then
    owns the output of the renderer.
  - Compile the renderer without use tracking. It also drops the uses of the
    renderer on screens, where they are valid, so E is better on every point.
  - Drop the regions outside the root in the core. The core then discards
    records that the sidecar authenticated, but it must consume each listed
    record.
  - Tell authors to keep story components out of renderer content. It fails
    the goal for code that renders correctly.
  - Record such uses without ranges. Every instance has a region under the
    instance contract.
- **Wider fix:** E. One recording scope covers every range recorder,
  `defineComponent` wrappers included.
- **Previous examples:** None found. The fallback test "the core accepts the
  kept records and compacted orders", at
  `tests/sidecar_story_suspense.test.ts:96-112`, covers plain HTML outside the
  empty root.
- **Related:**
  - [usage-record-format-versions.md](./usage-record-format-versions.md)
    records the earlier version change for Storybook usage. Options B, C,
    and D here change how readers read ranges. Apply the format rules of
    the release window in which the user chooses one. A and E change no
    format.
  - [react-lazy-first-render-fallback.md](./react-lazy-first-render-fallback.md)
    and
    [suspense-hides-mokly-render-errors.md](./suspense-hides-mokly-render-errors.md):
    the same function, `renderMarkup` in
    `packages/mokly/src/sidecar/render-markup.ts`. Option B of each renders
    with the static prerender API of React. That changes when a Suspense
    fallback reaches the output, which is one of the four cases that option E
    here tests. The branch that lands second runs the fallback test again.
    Neither item waits for the other.
  - [usage-slot-name-check-scans-declared-slots.md](./usage-slot-name-check-scans-declared-slots.md): the same function. That item changes the slot name check of `usage_references::validate` at `crates/mokly-model/src/usage_references.rs:100`, and this item changes lines 156-161 and 163-165 of the same function. The branch that lands second adapts. Neither item waits for the other.
  - `plans/follow-ups/hidden-regions-disable-element-inspection.md`: the same
    `documentRanges`. Its option A accepts regions that the browser hides as a
    whole. Build one rewrite of the check if both are chosen.
  - `plans/follow-ups/copied-template-markers-break-order.md`: the same order
    rule of `documentRanges`. Its option A drops the range order. Build one
    rewrite of the check if both are chosen.
- **Recommendation:** E. It keeps every root and range rule, covers all four
  cases, and changes no format. Its cost: renderer content on a component
  page records no use, as before track I.
- **Action:** decide after merge, because E changes the rule of the section
  "Root Output Boundary" for the uses of a configured renderer, and no recorded
  user decision covers that change.
