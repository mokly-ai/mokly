# An open Layers row draws every child

- **Severity:** Low. **Likelihood:** Rare. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-09, from the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`, finding 2 of the
  benchmark of the Layers tree in Milestone 19 of the element inspection plan.
- **Location:** `packages/viewer/src/shell/layers_rows.ts:139-175`
  (`layersRows`, which lists every row under an open row) and
  `packages/ui/src/layers-tree/layers-rows.tsx:161-210`, which draws each
  listed row as an `li` of the `role="tree"` list.
- **Reason:** No measured view comes near the cost, so the work starts with a
  measurement, which the change that built the tree did not need.

- **Terms:**
  - **Layers tree:** the tree at the top of Inspect that lists the
    components, elements, and slots of one frame's page
    (`docs/protocol/mokly-viewer-layers.md`).
  - **Map rows and tree rows:** the elements under `body` of a view, one row
    each in the element map file that the build wrote until 2026-12-11, now
    one element layer each, and the rows of the tree, which are the elements
    plus a row for each component region and each slot region.
  - **Default depth:** the open rows of a tree with nothing selected: each
    element row and slot row that holds a component stands open, so the paths
    down to the outermost components show.
  - **Shown rows:** the rows that the tree draws: the top rows and every row
    under an open row.
  - **Rows' region:** the scroll region of the tree's rows, under its head.
  - **Long task:** a main-thread task of 50 ms or more, which the browser's
    Long Tasks API reports.
  - **Windowing:** a list that draws only the rows in and near its view.
- **Background:**
  - The design call of 2026-12-02 in "The Layers tree" of the element
    inspection plan draws the rows under open rows only, because a frame's
    layer list can hold up to 1,000,000 layers, as the map could before it
    (`docs/protocol/mokly-frame-elements.md:100`).
    The tree has no windowing, so an open row draws all of its children.
  - Measured on 2026-12-09, with the product code of commit `5bd7f6f26`. On
    the example's 934 views (build of
    `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`),
    the tree shows a median of 27 rows at the default depth (p90 35, max 60)
    and 46 with the deepest element selected (max 86). Listing the rows takes
    a median of 0.02 ms and grows by 0.9 µs for each shown row. In the
    browser, on the largest view (882 map rows, 920 tree rows), the element
    rows show 64 ms after the press on Inspect, and the tree drew exactly the
    model's shown rows in every run. On the large fixture of
    `npm run fixture:large -- --variant html --areas 2 --screens 12 --rows 8`,
    the tree draws at most 18 rows.
  - On a synthetic map of 999,307 rows (the largest example view with 1,132
    plain copies of its page under one wrapper), the model listed 36 rows at
    the default depth. A selection in the last copy opened the wrapper, and
    the model listed 1,206 rows in 0.65 ms. Only the model ran on that map,
    with no browser. Nobody measured how long the browser takes to render
    1,000 or more rows of the tree.
  - The tree already sets `aria-setsize` and `aria-posinset` on each row.
  - A page with a long list: `npm run fixture:large -- --variant html --areas 1 --screens 2 --rows 1000`
    gives each screen one `div role="table"` with 1,000 `div role="row"`
    children (`tests/fixtures/large/html.ts:107-111` and `:124`). The table
    holds no component, so its row stays closed at the default depth, and a
    selection of an element inside it opens it.
- **Problem:** An open row with thousands of children draws thousands of
  rows, and no measurement shows what that render costs in the browser.
- **Impact if no action:** A selection in a long list, such as a table of
  1,000 rows, can be slow to show, and the cost stays unknown.
- **Root question:** Does the tree stay quick when an open row holds
  thousands of children?
- **Options:**
  - **A.** Measure the browser's render of an open row with 1,000 and 10,000
    children: generate the fixture above with `--rows 1000` and `--rows 10000`,
    serve it, and time a click on an element inside the table from its
    `pointerup` to the marked row in view, with the long tasks. The repository
    has no such browser timing script, so A writes one. When the selection
    holds a long task of 50 ms or more that the tree causes, the branch that
    takes A opens a follow-up item that asks the user about B or the CSS of
    "Left out"; otherwise it records the numbers and deletes this item.
    Effort: Small.
  - **B.** Draw only the rows in and near the view of the rows' region, and
    keep `aria-setsize` and `aria-posinset`. The keys and the scroll of the
    marked row need changes. Rows out of view leave the page, so find in the
    page and a screen reader's browse mode no longer reach them, a change
    that the user decides. Effort: Large.
  - **C.** Change nothing, because no measured view draws more than 86 rows.
    Effort: Small.
- **Left out:**
  - A "Show more" row under a long list, because it needs new copy and
    mockups, and B gives the same speed with no new interface.
  - `content-visibility: auto` on the rows, which skips the layout and the
    paint of rows out of view and keeps every row in the page. It is a fix,
    not a measurement, so it waits for the numbers of A like B.
- **Wider fix:** None, because this is the render of one component, not a
  class of defect.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/first-click-large-page-long-task.md`: the same
    benchmark, and the same scroll of the marked row, whose forced layout
    (10.7–11.8 ms on the largest view) can grow with the drawn rows.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: a weak link. It
    changes the static list of the same file and the class `.mbk-layers-rows`,
    which the live tree list uses too.
- **Recommendation:** A. It costs little, and its numbers show whether a fix
  is needed.
- **Action:** fix after merge, apply A, because no measured view of the
  example or the large fixture comes near this cost.
