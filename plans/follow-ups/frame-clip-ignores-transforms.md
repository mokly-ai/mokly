# Transforms break frame clips and scrolls

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from `calummoore/json-data-views-mm0d`, finding 87 of review round 2 of Milestone 5, with a problem that its finding check found.
- **Location:** `packages/frame/src/probe/clipping.ts:19-63` (`scrollport`, with its scale on each axis at lines 40-50), `packages/frame/src/probe/clipping.ts:106-126` (`overflowBounds`), `packages/frame/src/probe/clipping.ts:140-209` (`nodeClipper`), `packages/frame/src/probe/element_geometry.ts:36-61` (`nearest` and `scrollFirstBox`), `docs/protocol/mokly-frame-probe.md` (section "Delivery Constraints")
- **Reason:** The bug is Rare: no page of the repository turns or mirrors a scroll container, and no box of the two mockup builds changes in the `svg` cases.

- **Terms:**
  - **Client area:** the part of an element's box inside its borders and outside its scrollbars. `scrollport` in `clipping.ts` returns it in viewport pixels.
  - **Linear part:** the 2 by 2 matrix of a 2D transform without its translation. It rotates, mirrors, skews, and scales.
  - **Nearest scroll:** the scroll that brings a box into view by the shortest distance, as `scrollIntoView({ block: "nearest", inline: "nearest" })` does.
- **Background:**
  - The frame reports each box after clipping ancestors and occlusion (`docs/protocol/mokly-frame-adapter.md:118-119`). `scrollTo` and `scrollToElement` scroll the first box of a target into the nearest view, also inside inner scroll containers (`mokly-frame-adapter.md:127-128`, `docs/protocol/mokly-frame-elements.md:124-126`).
  - `scrollport` (`clipping.ts:19-63`) starts from the bounding rectangle of the element. It scales `clientLeft`, `clientTop`, `clientWidth`, and `clientHeight` on each screen axis by `rect.width / offsetWidth` and `rect.height / offsetHeight` (`clipping.ts:40-50`). The clip of each overflow ancestor (`overflowBounds`) and each scroll step use this client area.
  - `scrollFirstBox` (`element_geometry.ts:43-61`) divides the nearest distance on each screen axis by the same scale. It then calls `scrollBy` on the element's own axes (`element_geometry.ts:55-59`).
  - The scale on each screen axis is right only for a positive scale on each axis. A rotation, a mirror, or a skew on the element or on any ancestor swaps or mixes the axes. `getBoundingClientRect` then gives only the bounding rectangle of the turned box.
  - An element without `offsetWidth`, such as an outer `svg` or a `foreignObject`, gets the scale 1 (`clipping.ts:43-50`). So a transform or a `viewBox` on it or above it does not scale its client area.
  - A review fix of the same branch on 2026-12-02 brought in the client area and the scale on each axis. It stopped borders and classic scrollbars from counting as visible, and it stopped a `scale(2)` scroller from scrolling twice as far as the browser. `tests/browser/same_origin_scrollport.spec.ts` covers that fix and must keep passing.
  - The cover check clips each cover with the same rule (`packages/frame/src/probe/geometry.ts:104`). In Chromium, the hit test returns a clipped, unpainted child inside the border band of a turned scroller. So the cover check is right there only after the clip is right.
  - Each box stays one axis-aligned rectangle, the wire's `Box`. Chromium gives each fragment only as a bounding rectangle, and it does not ship `getBoxQuads`.
  - The probe budget: on 2026-12-01 Cal chose option B of decision 4 of the element inspection plan, "grow as needed". A change that needs more room raises the budget to the measured size of the built probe. It rounds the size up to the next 256 bytes, in minified uncompressed bytes. The raise needs no user decision. The section "Delivery Constraints" of `docs/protocol/mokly-frame-probe.md` holds the rule and the current budget, and `packages/frame/tests/probe_budget.test.ts` checks it. A new probe also changes the cloud contract fixtures, so run `cargo xtask mokly-fixtures` and commit its output.
  - The finding check measured 17 fixtures in Chromium 149 on 2026-12-02. Unless a fixture says otherwise, the container is an absolute 140 by 60 box with `overflow: hidden`, `box-sizing: content-box`, and `transform-origin: top left`. "The earlier code" is `0d75a0c98`, the code before the review fixes. The branch head gives the same results as `95414f615`, the commit of the review fixes. The prototype of D matched the painted pixels in all 17.
    1. `rotate(90deg)`, no border, and a 40 by 10 target 100 px from the left edge: all versions keep the box.
    2. Fixture 1 with a 20 px bottom border. The branch keeps 5 px of the 40 px length on screen, and the earlier code keeps all of it.
    3. `rotate(90deg)` with a 10 px border on each side and a 10 by 10 target at the inside corner: Chromium paints the target. The branch reports no boxes, and the earlier code reports the full box.
    4. `rotate(180deg)` with a 20 px bottom border and a 140 by 15 target at the top: the branch reports no boxes.
    5. `scaleX(-1)` with a 20 px left border and a 20 by 10 target 120 px from the left edge: the branch reports no boxes.
    6. `rotate(90deg)` with `overflow: auto`, a 20 px bottom border, a 62 px spacer, a 60 by 10 target, and a 20 px spacer. The target lies in the border band, where Chromium paints nothing of it. The earlier code and the branch keep a 10 by 60 box, although Chromium's hit test returns the target there. The review first gave this box as a lost box, and its check corrected that.
    7. A 100 by 100 box at `rotate(45deg)` with a 10 px border, and a 20 by 20 target at the inside corner. All versions keep the bounding box of the turned target.
    8. `rotate(-90deg)` with a 20 px right border and a 140 by 10 target at the top: all versions keep the box.
    9. A 40 by 20 `svg` at `rotate(90deg)`, whose child `rect` fills it. Chromium paints 20 by 40, and the element list of the branch keeps 20 by 20.
    10. A `rotate(90deg)` wrapper without overflow around a static box of fixture 3: the branch reports no boxes. So the transform need not sit on the clipping element.
    11. `scale(2)` with a 20 px bottom border, a 50 px spacer, and a 60 by 10 target: all versions keep the box.
    12. Fixture 6 with `overflow: hidden`: the same result as fixture 6.
    13. A 40 by 20 `svg` at `scale(2)`, whose child `rect` fills it. Chromium paints 80 by 40, and the element list of the branch keeps 40 by 20.
    14. A 16 by 16 `svg` icon at `scale(1.25)` from its center, whose child `rect` fills it. Chromium paints 20 by 20, and the element list of the branch keeps 16 by 16.
    15. A `zoom: 2` wrapper around a static box with a 20 px bottom border. The box holds a 50 px spacer and a 60 by 10 target, and all versions keep the target's box.
    16. A static box like the one in fixture 15, in a `foreignObject` of an `svg` that a `viewBox` scales by 2: the branch reports no boxes.
    17. A 145 by 92 card at `rotate(-5deg)` with a 1 px border and a 145 by 20 target: all versions keep the box.
  - In each fixture where the branch loses area, the earlier code reported the full box. The instance list of fixtures 9, 13, and 14 keeps the full box, because the box of the `svg` holds the box of its child.
  - The check also measured 9 scroll fixtures. Unless a fixture says otherwise, the container is an absolute 140 by 60 box with `overflow: auto`. It holds a 175 px spacer, a 60 by 10 target, and a 20 px spacer. A scroll request for the target gave these `scrollTop` values, against the browser's own nearest scroll. The prototype of D matched the browser in all 9.
    1. `rotate(90deg)` with a 20 px bottom border: 0 px in the earlier code and in the branch, against 125 px.
    2. `rotate(90deg)` without a border: 0 px against 125 px.
    3. `scaleY(-1)`, as in an inverted list: 0 px against 125 px.
    4. `scaleX(-1)` on a horizontal scroller with `white-space: nowrap`, a 300 px spacer, and a 20 by 10 target: 0 px against a `scrollLeft` of 180 px.
    5. `rotate(180deg)`: 0 px against 125 px.
    6. A `rotate(90deg)` wrapper around a static scroller with a 20 px bottom border: 0 px against 125 px.
    7. `scale(2)` with a 20 px bottom border and an 85 px spacer. The earlier code scrolls 30 px, and the branch and the browser scroll 35 px.
    8. `rotate(30deg)`: 68 px in the earlier code, 34 px in the branch, and 145 px in the browser.
    9. No transform, as a control: 125 px in all versions.
  - The scroll errors of these fixtures are older than the review fixes. The spec `tests/browser/same_origin_scrollport.spec.ts:14-15` has another `scale(2)` scroller, with a 65 px spacer, and it expects a scroll of 15 px (`:71`). The 220 px of **Previous examples** came from a fixture of the first review.
  - The `svg` and `foreignObject` cases are Rare too. On 2026-12-02 a scan looked for elements without `offsetWidth` that clip and whose rectangle differs from their client size plus their borders. It found 3 on 2 of the 474 light example documents and 336 on 4 of the 812 light cloud mockup documents. No descendant of any of them changes its box when the element gets the right scale.
  - No example entry, cloud mockup, site page, or `@mokly/ui` component rotates or mirrors a scroll container or a bordered clipping container. The only turned clipping elements are square, borderless SVG chevrons, which the branch measures right. Elsewhere a turned or mirrored scroller is a trick, such as an inverted list with `scaleY(-1)`.
  - The finding check of 2026-12-02 wrote the root question of this item. The transform can sit on a wrapper, it reaches every clipping ancestor and not only scrollers, and it cuts boxes both ways.
  - The review recommended B. Its finding check changed the recommendation to D, which is B with a concrete construction at Medium effort.
- **Problem:** `scrollport` treats the two screen axes apart, and it ignores the transforms of an element without `offsetWidth`. So turned, mirrored, or skewed containers get a wrong client area and scroll. In Chromium, a 90° scroller did not scroll where the browser scrolled 125 px, and a 90° container lost a painted 10 by 10 box.
- **Screenshot:** In a container turned 90 degrees with a 10 px border, a visible red target at the inside corner has no box, and the red box marks it.
- **Impact if no action:** A scroll request can succeed without revealing its target. A visible target can disappear from inspection, and a box can cover the border band of a turned container.
- **Root question:** How does the frame map a clipping ancestor's client area to the viewport, and a scroll distance back to its own axes, under any transform on its chain?
- **Options:**
  - **A.** Handle mirrored axes and quarter turns in the current helper. It fixes the reproduced cases and adds special cases to the rectangle calculation. It needs the computed transforms to tell 90° from −90° or to see a mirror, and it misses oblique angles and the scaled `svg`. Effort: Medium.
  - **B.** Share a projection from the container's own coordinates to the viewport. Use it to project the clip edges, and use its inverse for the scroll. It must handle turned shapes before it returns rectangles. Effort: Large.
  - **C.** In `scrollport`, clip at the border-box rectangle, as the earlier code did, in two cases. The first case is a `transform`, `rotate`, or `scale` on the element or an ancestor that is not a positive scale on each axis. The second case is an element without `offsetWidth` whose rectangle differs from its client size plus its borders. Keep the scroll code, and record the scroll half as a new follow-up item. C keeps the border-box clip of `main` in those cases, so it needs no doc change. A sentence that states this limit in a protocol page is a requirement change, and the fixer asks the user before the merge. Add measurement fixtures 2, 10, and 13 as browser cases, in the new spec that D names. Cost: the border and scrollbar band of such a container counts as visible again, and turned scrollers still do not scroll. C is the Small choice when only the clip loss that the review fixes caused matters. Effort: Small.
  - **D.** B, built from the 2 by 2 linear parts of the transforms:
    - Multiply the linear parts of `rotate`, `scale`, and `transform` from the root down to the container. Cache them for each measurement in `nodeClipper`.
    - Scale the product on each screen axis until the mapped border box has the size of `getBoundingClientRect()`. This folds in `zoom`, a `viewBox`, and an `svg` scale.
    - Anchor the map at that rectangle, and clip at the bounding rectangle of the projected client area.
    - Compute the nearest scroll in the container's own coordinates through the inverse map.
    - A chain with perspective falls back to the border-box clip that `main` uses today, and it keeps the current scroll. A fallback that keeps the behaviour of `main` for a case that the fix does not cover adds no rule, so D needs no doc change. If the fixer wants to state this limit in a protocol page, that sentence is a requirement change, and the fixer asks the user before the merge.
    - Add measurement fixtures 2, 3, 6, 9, 10, 13, 14, and 16, and scroll fixtures 1, 4, 7, and 8, as regression cases. Put them in a new spec beside `tests/browser/same_origin_scrollport.spec.ts`, such as `tests/browser/same_origin_transformed_clips.spec.ts`. A spec has one fixture page, and the gate caps a changed TypeScript file at 300 lines. `same_origin_scrollport.spec.ts` must keep passing.
    - The check's prototype was a new file of 123 lines and about 70 changed lines, which the repository does not keep. It matched the painted pixels in all 17 measurement fixtures and the browser's own scroll in all 9 scroll fixtures of **Background**.
    - The prototype grew the built probe by about 1,400 bytes, so the change raises the probe budget under the rule in **Background**.
    - Effort: Medium.
- **Left out:**
  - Native element scrolling alone. A Range has no `scrollIntoView`, so it cannot scroll the first fragment of a text range. The call can also scroll the page that embeds the viewer.
  - A one-pixel probe scroll that solves for the distance. It scrolls while it measures, and it still needs the client area of D. D is better on every point.
  - Hit-test sampling. Chromium's hit test returns an unpainted, clipped child inside a turned border band, so a hit test cannot find the clip.
  - `getBoxQuads`. Chromium does not ship it.
- **Wider fix:** D, as the finding check named it: B with a concrete construction. One map from each container's own coordinates to the viewport serves the clip and the scroll for any 2D transform on the chain. So no turned, mirrored, skewed, or scaled case needs a rule of its own. The first pass named B.
- **Previous examples:** On 2026-12-02 the first review of the same branch found a `scale(2)` scroller that scrolled 220 px where the browser scrolled 110 px. Its fix added the scale on each axis that this item replaces.
- **Related:**
  - [sheet-pan-reads-box-before-smooth-scroll.md](./sheet-pan-reads-box-before-smooth-scroll.md): the same scroll of the probe, whose `scrollBy` follows a page's smooth scrolling. Neither answer depends on the other.
  - [frame-clip-edges-follow-containing-blocks.md](./frame-clip-edges-follow-containing-blocks.md): a shared wider fix. That item decides which ancestors clip and at which edge, and D here maps each edge to the viewport. One helper can serve both, so fix them in one change, or let that item's helper return edges in each box's own space.
  - [frame-paint-rule-misses-css-cases.md](./frame-paint-rule-misses-css-cases.md): the same code. D caches the linear parts in `nodeClipper`, and that item caches its paint result there too.
  - [frame-cover-check-follows-hits-not-paint.md](./frame-cover-check-follows-hits-not-paint.md): the same code. Inside the border band of a turned container, Chromium hits a clipped child that paints nothing. The cover check is right there only after D corrects the clip.
  - [frame-clip-ignores-clip-path.md](./frame-clip-ignores-clip-path.md): the same code. A clip path lies in the element's own coordinates, so under a turned ancestor its bounding rectangle needs the map of D.
  - [canvas-touch-pinch-over-frames.md](./canvas-touch-pinch-over-frames.md), [probe-error-withholds-geometry.md](./probe-error-withholds-geometry.md), [viewer-hover-keeps-instance-after-error.md](./viewer-hover-keeps-instance-after-error.md), and [probe-nested-range-candidate-search.md](./probe-nested-range-candidate-search.md): the same probe budget. Each one also changes the probe size under the same budget rule. D here adds about 1,400 bytes, the most of these items, and the change that lands second measures the probe again.
  - [text-only-copies-lack-a-target.md](./text-only-copies-lack-a-target.md): the same code. Its option C changes `__scroll` to scroll to a range, and the row scroll of its option D uses `scrollToElement`. Both call `scrollFirstBox`, which this item changes under a transform. Neither answer depends on the other.
  - [route-copy-differs-from-scrolled-range.md](./route-copy-differs-from-scrolled-range.md): the same code. Its options A and C change `__scroll`, which calls `scrollFirstBox`. Cal chose option B there on 2026-12-04, which keeps `__scroll` and takes the copy that the scroll brings into view. Neither answer depends on the other.
- **Recommendation:** D. It fixes both directions of the clip error and the older scroll half for any 2D transform, and its prototype matched the browser in all 26 fixtures.
- **Action:** fix after merge, apply D, because the bug is Rare: no page of the repository turns or mirrors a scroll container, and no mockup box changes in the `svg` cases.
