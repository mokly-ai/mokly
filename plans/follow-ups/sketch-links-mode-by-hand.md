# Page sketches set their link mode by hand

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: the wider fix of
  finding 16 of its second review, which repeats finding 1 of its first
  review.
- **Location:** `examples/basic/specs/design/parts/sketch_links.tsx`
  (`DepictedTabScope`, `useSketchTargets`, and `SketchLink`);
  `examples/basic/specs/design/canvas/parts/nav_rows.ts` (`SCREEN_TARGETS`);
  the page sketches in `examples/basic/specs/design/parts/mini_screens.tsx`,
  `mini_views.tsx`, and `mini_toolbar.tsx:54-55`, and the handbook of
  `examples/basic/specs/design/canvas/evidence/parts/sketches.tsx:68-75`,
  which renders `ExampleDocument` of `examples/basic/specs/document.tsx:10-48`;
  the tab that `CanvasShell` gives `DepictedTabScope`, in
  `examples/basic/specs/design/canvas/parts/shell.tsx:175`; and the callers
  that pass `inert`, such as
  `examples/basic/specs/design/canvas/loading/parts/welcome.tsx`,
  `canvas/evidence/unchanged.tsx`, `canvas/parts/changes_sketches.tsx`,
  `canvas/components/parts/sketches.tsx`, and
  `examples/basic/specs/design/library/canvas/canvas-frame.tsx`.
- **Reason:** The fix moves about a dozen call sites, some outside the files
  that the branch changed, which is more than its review fix needed.

- **Source:** Review.
- **Category:** Mockup.
- **Terms:**
  - **Canvas artboard:** one static design page under
    `examples/basic/specs/design/canvas`, published as `design/canvas/**`,
    that draws the Mokly viewer in one state.
  - **Page sketch:** a small drawing of a page of the example inside a frame
    of an artboard, such as `MiniWelcome`, `MiniDetails`, the Toolbar, or the
    Getting started handbook.
  - **Browse:** the first tab of the right panel, in which a click on a frame
    acts on the page, so a link follows.
  - **Canonical branch:** the catalogue state that most artboards share. An
    artboard on a branch of its own, such as the handbook branch, keeps its
    page links as pictures.
- **Background:**
  - On a Browse artboard of the canonical branch, a page sketch's links open
    the Canvas artboard of the screen that they name. On Inspect, on the
    Changes tab, in a library sample, and on a branch of its own, they stay
    pictures.
  - `CanvasShell` gives the depicted tab to `DepictedTabScope`.
    `useSketchTargets(inert)` returns the targets of `SCREEN_TARGETS` only on
    Browse, and only when its caller does not pass `inert`. `SketchLink` draws
    a link when it gets a target, and a span otherwise.
  - So most sketches take an `inert` prop or a `targets` prop, and each
    caller chooses. About a dozen calls pass `inert`, such as the Welcome
    sketch of the loading states and the samples of the library's canvas
    frame.
  - `MiniToolbar` takes neither prop. It calls `useSketchTargets(false)`
    (`mini_toolbar.tsx:54-55`), so its Actions follow on every Browse
    artboard that draws it.
  - The handbook does not use `SketchLink`. `Handbook`
    (`canvas/evidence/parts/sketches.tsx:68-75`) reads `useSketchTargets`
    and passes Welcome's target, or `readOnly`, to `ExampleDocument`
    (`examples/basic/specs/document.tsx:10-48`). The example's real Getting
    started page renders the same document
    (`examples/basic/specs/catalogue.tsx:176`).
  - No part records whether an artboard shows the canonical branch.
    `CanvasShell` gives the scope only the tab
    (`canvas/parts/shell.tsx:175`), and an artboard on a branch of its own
    passes `inert` to its sketches.
- **Problem:**
  - Reviews of 2026-12-03 found this class twice. First, every Browse page
    sketch drew its links as pictures, until commit `b86d3471e` gave the
    sketches the depicted tab. Second, the handbook's Open Welcome link on
    `design/canvas/browse/page` and the Toolbar's Browse details and Browse
    welcome on `design/canvas/stage/component-set/toolbar` drew as text. The
    handbook had no link, and `MiniToolbar` received no targets.
  - The fix round of the branch brought the handbook and the Toolbar into the
    scope, and it gave the handbook branch an `inert` input. But a sketch
    still follows its links or not through the props that its caller passes.
    So a new caller can draw a real link as text, or let a branch of its own
    open the canonical branch.
- **Impact if no action:** A new Browse artboard can show a working page link
  as text, and a reader cannot follow it, as in the two defects.
- **Root question:** How does each page sketch know whether its links follow,
  without each caller choosing?
- **Options:**
  - **A.** `SketchLink` owns the rule. It takes the screen that it names and
    reads its target from one scope: the depicted tab, and whether the
    artboard shows the canonical branch's current version. `CanvasShell`
    gives the scope that branch beside the tab, because no part records it
    today. The link of `ExampleDocument` reads the same scope, and outside a
    Canvas artboard it keeps the example's own target. The per-sketch
    `inert` and `targets` props go. About a dozen call sites change, some
    outside the files that the branch changed. Effort: Medium.
  - **B.** Render the real previews of the example's pages, with one map from
    product links to Canvas targets. It adds rendering and attribution work.
    Effort: Medium.
  - **C.** Keep the props, and add a check that each Browse artboard of the
    canonical branch draws its page links as links. It finds a missed sketch
    but does not prevent one, and a test for the class needs the user's
    approval. Effort: Medium.
- **Left out:**
  - Product URLs on the sketch links, because they take the reader out of the
    Canvas family.
  - Change nothing, because each new caller then chooses again, which is the
    cause of both defects.
- **Wider fix:** A. When `SketchLink` reads the scope, no caller can choose a
  wrong mode.
- **Previous examples:** The two defects above, fixed in commit `b86d3471e`
  and in commit `d871af327`, the second fix round of the branch.
- **Related:**
  - [canvas-tab-links-pair-by-hand.md](canvas-tab-links-pair-by-hand.md)
    shares `SCREEN_TARGETS` in `canvas/parts/nav_rows.ts`. Its record of
    every link can also give the sketches their targets.
  - [canvas-phone-sheet-explicit.md](canvas-phone-sheet-explicit.md): the
    same scope. Its option G passes the open panel sheet into the canvas
    scope beside the tab, in the same way as A here gives that scope the
    canonical branch. One branch can add both values. Neither answer
    depends on the other.
- **Recommendation:** A. It puts the rule in the one part that draws each
  link, so that a new sketch follows it.
- **Action:** fix after merge, apply A, because it moves about a dozen call
  sites, some outside the files that the branch changed. A keeps each
  current link and picture, so it changes no requirement.
