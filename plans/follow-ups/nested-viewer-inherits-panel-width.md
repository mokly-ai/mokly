# A nested viewer inherits the outer panel width

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/agents-panel-m36-wider-right-panel-4vfa`, review round 1,
  finding 601.
- **Location:**
  - `packages/ui/src/shell-layout/root-marks.ts:37-50`,
    `canvasLayoutMarks`, which sets `--mbk-panel-width` on a viewer root
    only when its caller gives a width. Its callers are
    `packages/ui/src/embedded-layout/embedded-layout.tsx:195` and
    `packages/ui/src/shell-layout/shell-layout.tsx:202`, which never gives a
    panel width.
  - `packages/viewer/src/shell/host_tab.tsx:110-124`, `hostTabWidth`, and
    `packages/viewer/src/shell/embedded_viewer.tsx:82`, which give the width
    only while a host tab is current.
  - `packages/ui/src/floating-panel/floating-panel.css:66` and `:104`, and
    `packages/ui/src/shell-layout/shell-layout.css:107` and `:124`, which
    read `var(--mbk-panel-width, 312px)` on both sides of the panel step.
- **Reason:** Only an app that mounts one viewer inside another meets it,
  and the fix costs the same after the merge.

- **Terms:**
  - **Viewer root:** the outer element of one `@mokly/viewer` instance, the
    element with `data-mokly-shell`.
  - **Host tab:** a tab that an embedding app adds to the right panel
    through `slots.hostTabs`. Its optional `width` sets the right panel's
    width while the tab is current.
  - **`--mbk-panel-width`:** the CSS custom property that carries a viewer
    root's right panel width to its floating right panel and to the
    canvas's end inset.
  - **Panel step:** the 73.75rem media query, below which the right panel
    is 28px narrower.
- **Background:**
  - `docs/protocol/mokly-viewer.md:219-220` says that several viewers can
    mount in one document with independent state. The `content` of a slot, such as
    `sidePanel.content`, is any React node, so an app can mount a second
    viewer in it.
  - A root sets `--mbk-panel-width` only while its host tab is current.
    Otherwise it sets nothing, and the stylesheets fall back to 312px.
  - CSS custom properties inherit, and no `@property` rule stops it.
- **Problem:** An inner viewer on Inspect sets no width, so it reads the
  outer viewer's value. A check in headless Chromium measured it: a page
  that linked the built `packages/ui/dist/styles.css` and held two nested
  viewer roots, the outer with `--mbk-panel-width: 440px` and the inner on
  Inspect with none. The inner panel was 440px at a 3000px window and 412px
  at 1100px, and the inner end inset was `calc(440px + 16px)`. With a reset
  on each root, the inner panel was 312px and 284px, and the outer stayed
  440px and 412px.
- **Impact if no action:** A tab switch in the outer viewer resizes the
  inner viewer's right panel and narrows its stage.
- **Root question:** How does every viewer keep its own panel widths when
  one viewer sits inside another?
- **Options:**
  - **A.** Give `--mbk-panel-width` a CSS default on each viewer root, which
    the root's inline width overrides. Each later root width needs its own
    default by hand. Effort: Small.
  - **D.** Make `canvasLayoutMarks` set each width that a root gives its
    panels from one typed table: the caller's value, or `initial` when the
    root has none. Use `initial`, not `unset`, because `unset` inherits.
    Both callers use the helper, so a nested root never reads an outer
    width, and the type makes a width that a later change adds get the same
    reset. Change the viewer test expectations of an empty
    `--mbk-panel-width`, in `packages/viewer/tests/host_tab.test.tsx` and
    `host_tabs.test.tsx`, which read it through `panelWidth` in `host_tab_fixture.tsx`, to
    `initial`. Add a harness option to `packages/viewer/tests/browser_entry.tsx`
    that mounts a second viewer in the first viewer's side panel, and a case
    in `tests/browser/viewer_host_tab.spec.ts` that measures the inner panel.
    The root's inline style then always holds both widths. Effort: Small.
  - **C.** Write a default for each panel width and each stage inset on each
    viewer root by hand, next to the app's overrides, and add the nested
    browser case of D. It costs more than D, and each later width again
    needs its own default. Effort: Medium.
- **Left out:**
  - A fallback on the panel's CSS rule: it still reads an inherited value.
  - Say in the protocol that a viewer does not nest: A keeps the capability
    at the same cost, and that would change a requirement.
  - A test that every root width has a default: D prevents the case
    without a guard, and a test for the class needs the user.
  - Move the width to the main region with a default there: it still needs
    a default for each width by hand, as A does, and it splits the widths
    between two elements, so D is better on every point.
- **Wider fix:** D. It resets each width that a root sets, also one that a
  later change adds.
- **Previous examples:** None found. `tests/browser/viewer_theme.spec.ts:166`
  checks that two sibling viewer roots keep their own appearance, but no
  test nests one viewer in another.
- **Related:** `plans/follow-ups/host-tab-width-can-hide-the-stage.md`: the
  same code. If its option B makes every root set its own panel width on
  every tab, that also closes this item. Then only the nested browser case
  remains.
- **Recommendation:** D. It stops the leak for each width at Small effort.
- **Action:** fix after merge, apply D, because only a nested viewer meets
  it and the fix costs the same later.
- **Done when:** a viewer inside another keeps its own panel widths, and
  `docs/protocol/mokly-viewer.md` loses the part of its status line that
  links this item.
