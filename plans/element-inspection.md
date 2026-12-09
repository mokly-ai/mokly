# Element inspection

Status: Active. On branch `calummoore/json-data-views-mm0d`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. Cal answered decisions 1 to 9 by 2026-12-02, and on 2026-12-02 also review items 46 (E) and 3 (B) of the core maps branch and finding 81 (D) of the Milestone 5 review. Decision 8 chose a new option I, a split between a Browse mode and an Inspect mode. On 2026-12-03 Cal answered decisions 13 to 22, the questions that option I left open. On the same day he answered findings 95 (A), 99 (G), 100 (C), and 102 (A) of the Milestone 6 review, and four follow-up items: the link test floors (C), the merge step (B), and two process rules that stay as they are (A). So decisions 1 to 22 are answered, and no open item is a decision of this plan. Numbers 10 to 12 name other items of the same conversation. On 2026-12-04 Cal answered items 107 to 129, the open items of the same conversation. He chose A for item 118, C for item 123, and option H of its follow-up item for item 122. Every other item got its recommendation. Milestones 25 to 28, and new TODOs of Milestones 7 and 18 to 21, applied the answers that this plan built. The separate pull requests for items 107, 113, 115, 118, 122, 132 (A), and 133 (D) merged on 2026-12-04. They are #705 and #706 into `main`, and Firna-AI/skills#117 into the shared skills. Cal set the Preview event policy on the same day. Item 115 stays open until a failed run names its cause. Milestone 27 applies the rule of item 113 to this plan's own recorded call. A design call of 2026-12-04 settles [`instance-copies-share-one-outline.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/instance-copies-share-one-outline.md) under Cal's answer to item 126. Later on 2026-12-04 Cal also answered items 130 (B), 137 (E, with the path of A), 138 (B), 139 (C), 140 (C), 141 (A), 142 (B), 144 (C), and 145 (B), each by its recommendation. Milestone 27 states them. Milestone 7 built items 137, 139, and 140, the rule of item 141 in the canvas selection, and the runtime check of item 130 after each `geometry` event. Milestone 8 wired the clicks and the hover outline to the rule of item 141, and deleted item 141 on 2026-12-08. Milestone 21 built B of item 125, the Layers part of B of item 130, and B of item 142. It built D of item 126 and the design calls on the outline of a copy and on copies that render only text in the canvas selection and in the copy rules of the viewer, and deleted their six items on 2026-12-08. Of the copy rules, `clickCopy` in `packages/viewer/src/shell/canvas_click_copy.ts` gives the copy of a canvas click, and since Milestone 8 the hover outline of an instance with copies draws that copy too. `scrollToCopy` in `packages/viewer/src/shell/copy_scroll.ts` scrolls to the copy of a row, and since Milestone 19 the press of a Layers row calls it. Milestone 21 also built the pending state of item 127 in the Layers model. Milestone 20 built item 138. Milestones 18 and 19 built item 144 after the mockups of Milestone 30. On 2026-12-05 Cal answered the open items of the conversation. Items 131 and 136 stay follow-up items for after the merge: `plans/follow-ups/frame-tag-checksum-misses-sibling-swaps.md` and `plans/follow-ups/frame-record-lacks-mount-rejection-code.md`. He chose A for item 135, A for item 147, A for item 148, and C for item 149. Milestone 31 built items 135 and 149, Milestone 7 built item 147, Milestone 30 drew item 148, and Milestones 18 and 19 built it. He also chose C for item 143, which sets the process for the rest of this plan, as the section "Process from 2026-12-05" says. On 2026-12-06 Cal chose B for item 146, [`plans/follow-ups/design-catalogue-rule-checks.md`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md), and C for item 134 of the shared skills, which a separate pull request into `Firna-AI/skills` applies. Milestone 32 built B of item 146 and deleted its item on 2026-12-07. Milestone 18 built items 128 and 129 and deleted them on 2026-12-08. On 2026-12-09 Milestone 19 built the Layers tree at the top of Inspect, deleted Inspect's Components section and the instance tree under decision 15's C, and built the highlight's nested focus. It built the answers to items 123 (C), 127 (A), 144 (C), 145 (B), and 148 (A), and deleted their five items: `nested-highlight-tags-overlap.md`, `inspect-first-click-before-map.md`, `phone-selection-under-open-sheet.md`, `highlight-label-clamp-has-no-rule.md`, and `selection-taller-than-sheet-strip.md`. On 2026-12-08 Cal answered items 184 (B), 185 (B), and 186 (C). Milestone 33 built them on the same day and deleted their three items. These items still wait for Cal, and none blocks this plan: `plans/follow-ups/image-gate-starter-timeout-flaky.md`, `plans/follow-ups/desktop-release-before-layout-release.md`, the blocked sweep of `plans/follow-ups/canvas-covered-link-sweep.md`, `plans/follow-ups/windows-base-skips-storybook-main-below-colon.md`, and `plans/follow-ups/denied-directory-rule-contradicts-walk.md`.

The viewer selects only component instances. In Inspect, a click on a frame
selects the innermost instance under the pointer, and a host attaches markers
to instances only. A reader cannot select a plain element, such as a heading
or a `div`. The reader cannot see the element's tag, classes, or source line.
A host cannot attach a comment or an agent reference to the element. The
frames know only instance regions, which the core marks with comments, and the
frame probe sends only instance keys and boxes.

This change keeps the HTML pages. The core writes one element map for each
view of a screen or a component. The map lists the elements of the page body
in document order. For each element it gives the tag, the parent, the owning
region, the authored `id` and `class`, and the source location when the
element was authored in HTML. The frame code reports an element by its number
in that order, and the viewer reads the element's details from the map. Serve
frames stay without scripts, and the frame probe still sends no page text.

The change does not cover these:

- a JSON page format, and shared style files;
- comparison copies by reference, which workspace W-443 builds;
- the comment UI of Mokly Cloud, which workspace W-297 plans, and an agent
  chat;
- the CSS rules of an element;
- element maps for pages, Markdown documents, comparison panes, and removed
  previews;
- the server step of Mokly Cloud's comments that carries a reference to a
  later publication with the alignment crate, which W-297 builds;
- a JavaScript build of the alignment for hosts without a Rust server;
- the web fonts of a private comparison document, which load without the
  catalogue cookie.

Contract owners:

- A new page, `docs/protocol/mokly-element-map.md`: the map format, the
  element numbers, the runtime check, and the routes.
- A new page, `docs/protocol/mokly-frame-elements.md`: the element methods of
  the frame adapter and their rules.
- A new page, `docs/protocol/mokly-viewer-element-selection.md`: element
  selection on the canvas. It continues in
  `docs/protocol/mokly-viewer-element-host-features.md`, which holds the host
  features: the element events, the element pick, element markers, element
  highlight, and scroll to an element.
- A new page, `docs/protocol/mokly-element-references.md`: the element
  reference, the alignment of two maps, and its results.
- The [viewer API](../docs/protocol/mokly-viewer-api.md) and the
  [shell fences](../docs/protocol/mokly-shell-fences.md): the host
  transport and its credential rule.
- [Frame probe wire](../docs/protocol/mokly-frame-probe-wire.md) and
  [frame probe](../docs/protocol/mokly-frame-probe.md).
- [Canvas selection](../docs/protocol/mokly-viewer-selection-canvas.md) and
  the [component inspector design](../docs/protocol/mokly-component-inspector-design.md).
- For option I of decision 8: a new page for the Layers tree, such as
  `docs/protocol/mokly-viewer-layers.md`, and the
  [frame adapter](../docs/protocol/mokly-frame-adapter.md) for the frame's
  Inspect state of decision 20. The
  [selection contract](../docs/protocol/mokly-viewer-selection.md), the
  [component explorer](../docs/protocol/mokly-component-explorer.md), the
  [canvas stage](../docs/protocol/mokly-shell-canvas-stage.md), and the
  [device chrome](../docs/protocol/mokly-shell-device-chrome.md) change too.
- [Artifact paths](../docs/protocol/mokly-artifact-paths.md),
  [shell delivery](../docs/protocol/mokly-shell-delivery.md),
  [static build](../docs/protocol/mokly-export.md), and
  [format versions](../docs/protocol/mokly-format-versions.md).
- The cloud's [artifact compatibility](../docs/protocol/cloud/mokly-artifact-compatibility.md),
  [catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md),
  [viewer](../docs/protocol/cloud/viewer.md), and
  [viewer host](../docs/protocol/cloud/viewer-host.md).
- The READMEs of `packages/frame`, `packages/viewer/src/shell`,
  `packages/viewer/src/previews`, `packages/ui`, `packages/app`,
  `crates/mokly-html`, `crates/mokly-server`, `crates/mokly-static`, and
  the new `crates/mokly-element-match`, and the
  [Rust core architecture](../docs/architecture/rust-core.md).

Replaced ways:

- Mokly Cloud's private comparison overlay → the comparison itself, through
  the host transport of decision 6. The mockups move in Milestone 1. The app
  moves, and the overlay is deleted, in Milestone 11. Consumers:
  - the `comparison` error handler and the stage overlay in
    `packages/app/src/viewer/published.web.tsx:99-108`;
  - the step at `packages/app/src/_tests_/viewer/access.spec.ts:198-233`;
  - the cloud mockups that draw `comparisonBlocked` and
    `ComparisonOverlay` under `docs/mockups/src/screens/product/viewer/`,
    the `comparison` state of
    `docs/mockups/src/entries/product/viewer/standalone/catalogue.mockup.tsx`,
    and their tests `docs/mockups/src/_tests_/folio.test.ts` and
    `docs/mockups/src/_tests_/viewer-recovery.spec.ts`;
  - the overlay rule of `docs/protocol/cloud/viewer.md:49-55`.
- The tag checksum that hashes the full tag of each row → a checksum of one
  fixed-width digest for each distinct tag. Cal chose this on 2026-12-04, as
  option C of [the item `tag-checksum-work-bypasses-budget.md` at commit `43b972adb`](https://github.com/mokly-ai/mokly/blob/43b972adb579d612c5058ba98ecc127ab1d45d44/plans/follow-ups/tag-checksum-work-bypasses-budget.md).
  Milestone 25 moves every consumer in one change and keeps no converter.
  Consumers:
  - the writer `number_body` in `crates/mokly-html/src/element_map.rs`
  - the Rust reader, `validate` in
    `crates/mokly-model/src/element_map_validation.rs` with `checksum_tag` in
    `crates/mokly-model/src/element_map.rs`
  - the frame check, `checksum` and `verify` in
    `packages/frame/src/probe/elements.ts`
  - the section "Checksum And Digest" of `docs/protocol/mokly-element-map.md`
  - the shared corpus `packages/viewer/tests/fixtures/element-maps/` with its
    three core maps, and the cloud contract fixtures under
    `crates/mkc-mokly-contract/fixtures/`
  - the Rust tests, the frame tests, and the example of
    `crates/mokly-element-match/README.md` that pin checksum values
- The region tuple `[kind, key, placement]` → the tuple `[kind, key, place]`.
  `place` is null for a region that holds an element, and `[parent, position]`
  for a region that holds none, under Cal's answer B to item 125. Cal chose
  the removal of `placement` on 2026-12-04, as option D of
  [the item `region-placement-repeats-region-order.md` at commit `43b972adb`](https://github.com/mokly-ai/mokly/blob/43b972adb579d612c5058ba98ecc127ab1d45d44/plans/follow-ups/region-placement-repeats-region-order.md). Milestone 25
  moves every consumer in one change and keeps no converter. Consumers:
  - the writer's `region_table` in `crates/mokly-html/src/element_map.rs`
  - `ElementRegion` in `crates/mokly-model/src/element_map.rs`, its encoder
    in `crates/mokly-model/src/element_map_encoding.rs`, and the generated
    type `packages/model/src/generated/catalogue/ElementRegion.ts`
  - the placement check of `validate_regions`, with
    `ContractViolation::ElementPlacement`
  - `region_keys` and `key` in `crates/mokly-element-match/src/regions.rs`
  - the Rust tests that build region tuples, the corpus cases of the rule
    `placement`, and the corpus README
  - the sections "Format" and "Valid Maps" of the map page, and the step of
    the section "Alignment" of `docs/protocol/mokly-element-references.md`
    that pairs the regions
- Inspect's Components section and the instance tree of
  `@mokly/ui/instance-tree` → the Layers tree of `@mokly/ui/layers-tree` at
  the top of Inspect. Cal chose this on 2026-12-03, as option C of
  decision 15. Milestone 16 moved the mockups, and Milestone 17 moved the
  protocol pages. Milestone 19 moved every other consumer on 2026-12-09,
  deleted the old way, and keeps no converter. Consumers:
  - the package: `packages/ui/src/instance-tree/` with `InstanceTree`,
    `InstanceNode`, `InstanceViewport`, and `InstanceTreeUsage`, its
    `./instance-tree` export in `packages/ui/package.json`, its import in
    `packages/ui/src/styles.css`, the `.mbk-instance-select` rule of
    `packages/ui/src/inspect-panel/inspect-panel.css`, and its entries in
    `packages/ui/README.md`
  - the viewer: `packages/viewer/src/shell/workspace_instances.tsx`, the
    Components section of `workspace_panel.tsx` and `workspace_inspect.tsx`,
    `instances` and its reveal in `workspace_selection_view.tsx`, the
    `instances` input of `workspace.tsx`, `orderedInstances` of
    `packages/viewer/src/components/views.ts`, and
    `element_details_line.ts`, whose line the Layers model now gives
  - the tests: `packages/ui/tests/instance-tree.test.tsx` with its entry in
    `scripts/verification/viewer-shard-weights.json`, and the viewer tests
    `copy_inputs.test.tsx`, `scoped_shell_usage.test.tsx`,
    `canvas_escape_active_frame.test.tsx`, and
    `element_workspace_fixture.tsx` under `packages/viewer/tests/`
  - the browser specs and helpers under `tests/browser/`:
    `shell_example_components.spec.ts`,
    `component_explorer_navigation.spec.ts`,
    `component_explorer_inspection.spec.ts`,
    `shell_usage_delivery.spec.ts`, `react_comparison_evidence.spec.ts`,
    `canvas_selection_reveal.spec.ts`, `canvas_sheet_pan.spec.ts`,
    `panel_actions.ts`, and `sheet_pan_actions.ts`
  - the docs: the shipped guide `docs/guides/catalogue/details.md`, the
    removal note of `docs/guides/start/upgrade.md`,
    `packages/viewer/code.md`, `packages/viewer/src/shell/README.md`, and
    the status lines of the protocol pages that linked Milestone 19

## Decisions

### 1. How the viewer learns a screen's structure

Chosen: **B**, on 2026-11-30, by Cal, as item 1 of the "json data views"
brainstorm in workspace W-440. Keep the HTML pages, and write an element map
for each view.

- Reason: it gives element selection, element details, and comments on any
  element. It keeps the frames, the security rules, and pages that open from
  disk. The map is a subset of a JSON page tree, so it does not stop that tree
  later.
- Rejected: **A**, change nothing. **C**, one JSON tree for each view that a
  Mokly script builds into each frame. C costs several times B. Serve frames
  would need scripts, each page would need the script to show anything, and
  every reader of pages would change.
- Left out: React renders the JSON in the viewer page with no frame, because
  media queries then follow the viewer window and publication content runs on
  the app origin. The selection and the pins drawn inside the page, because
  host pins cannot enter a cross-origin frame and page CSS restyles them.
  Script-free frames on the app origin for every host, because that breaks the
  separate-origin rule of `docs/protocol/cloud/viewer.md`.
- This answer keeps the separate origin and the frame probe. That is option A
  of item 2 of workspace W-410 ("html comment"). That item stays open in its
  own workspace until Cal answers it there.
- Item 2 of the same brainstorm chose comparison copies by reference.
  Workspace W-443 builds it.

### 2. How a reader selects an element on the canvas

Chosen: **F**, on 2026-12-01, by Cal. A click selects the innermost component
under the pointer, as now. A click on the selected component, or inside the
component of the selected element, selects the element under the pointer. A
click outside every component selects its element at once. Escape goes up one
step, and hover outlines what the next click selects.

- Reason: it keeps today's first click, and it works with a mouse and a touch
  screen without a double-click, which selects text in the frame.
- Rejected: **A**, Alt-click, because the gesture is hidden and a touch screen
  has no equivalent. **B**, a double-click, because it selects a word in the
  frame and can zoom on a touch screen. **C**, a canvas control, because it
  adds a mode that the reader must turn off. **D**, every click selects the
  element, because the component's props move one step away from every click.
  **E**, a new Elements tab, because component props and element details
  would live in separate tabs. **G**, elements in the Components list, because
  the reader must find the element in a list, and the keyboard path of the
  design gives the same access. **H**, a right-click menu, because it replaces
  the browser's own menu in the frame.
- Left out: element details on hover only, because a comment needs a chosen
  element. Keyboard steps on the canvas alone, because they cannot choose the
  element under the pointer.
- The options check of 2026-11-30 added F, G, and H, and it moved the
  recommendation from B to F.

### 3. How an element reference finds its element in a later build

Chosen: **I**, on 2026-12-01, by Cal, after he asked for best matching. A host
aligns the map of the reference's build with the later map, region by region.
Unchanged runs of rows anchor first and give certain answers. A unique `id`,
then a unique tag and text digest, give certain moves. Only then does a scored
guess run, and the result marks it as a guess. Each later element serves at
most one earlier element. One implementation lives in a `mokly-*` crate, and a
host runs it where it can read both maps, such as Mokly Cloud's server.

- Reason: it is best matching with certain answers for common edits, such as
  an inserted row or a class change elsewhere in the region. It guesses only
  when it must, and it marks each guess, as region pairing does. One
  implementation keeps the viewer and the server in agreement.
- Rejected:
  - **A**, the same document only, because any style or text edit detaches
    the reference.
  - **B**, a key from the owner and the tag path, because an insert among
    identical rows moves the reference to a neighbour with no sign.
  - **C**, B's matching in the viewer only, because a server cannot check it.
  - **D**, keys only for elements that the author names, because authors must
    name each element that reviewers may comment on.
  - **E**, one digest for each map, because one added element detaches every
    reference of the view.
  - **F**, one digest for each region, because one added row detaches every
    reference of its region.
  - **G**, best matching from a stored description, because two siblings that
    swap their text resolve on the wrong sibling, and one insert turns every
    reference of the region into a guess.
  - **H**, G without text, because more elements tie, and a position
    tie-break repeats B's failure as a guess.
  - **J**, unique identity only, because the options check measured that 72%
    of the example's elements have no unique identity in their owner.
- Left out: text alone, because 70% of the example's elements have no text of
  their own. Source lines followed through Git, because React screens have no
  element lines. Matching in the live frame, because a server cannot check an
  untrusted frame. A point inside the component, because it finds whatever
  sits there now; W-297 keeps it as its point fallback. A match in the core at
  build time, because the core never sees the build of a comment.
- Cost: a host without the earlier map cannot follow a reference. Mokly
  Cloud's comments work in W-297 adds the server step. Each map gains a
  32-bit digest of each element's own text. The options check measured that
  the example's maps then grow from 1.23 MB to 1.50 MB with gzip.
- The options checks of 2026-11-30 and 2026-12-01 added options E to J. The
  recommendation moved from B to F, then to G, then to I.

### 4. How much the frame probe script may grow

Chosen: **B**, on 2026-12-01, by Cal, who answered "grow as needed". The
budget stays. Each change that needs more room raises it to the measured size
of the built probe, rounded up to the next 256 bytes. The unit stays
minified, uncompressed bytes.

- Reason: the probe grows with each feature that needs it, and the budget
  still stops growth that no change asked for.
- Design call (2026-12-01): "grow as needed" reads as B, not E. Both let the
  probe grow, and B keeps the guard.
- Rejected: **A**, 13 KiB, because it fixes headroom that no change needs
  yet. **C**, shrinking the existing code, because nobody knows whether the
  room exists. **D**, a second script, because it adds a request, and the
  probe contract forbids network requests from the script. **E**, no budget,
  because it removes the guard. **F**, a gzip budget, because it changes the
  unit of the rule.
- Left out: hit testing on the host, because it saves no probe bytes.
  Element inspection in Serve only, because Mokly Cloud would get none.
- The options check of 2026-11-30 added F and recommended it.
- On 2026-12-01, pull request #634 raised the budget from 11 KiB to 12 KiB
  (12,288 bytes) for the measurement that keeps pages with many instances
  responsive. After that change the probe is 12,251 bytes. Milestone 6 raises
  the budget again under the rule above.
- On 2026-12-02, Milestone 5 raised the budget to 13,568 bytes under the
  rule above. The click fixes and the element hooks of the shared runtime
  made the probe 13,375 bytes.
- On 2026-12-02, the review fixes of Milestone 5 raised the budget to 14,848
  bytes under the same rule. The shared scrollport, the clip cache, and the
  shared box budget made the probe 14,643 bytes.
- On 2026-12-02, the second review fix of Milestone 5 raised the budget to
  15,104 bytes under the same rule. The cover check that walks the browser's
  hit stack made the probe 15,002 bytes.
- On 2026-12-02, the merge of `main` with pull request #642 raised the
  budget to 15,360 bytes under the same rule. The probe with the canvas pan
  over inactive frames and the element inspection is 15,339 bytes.
- On 2026-12-02, Milestone 14 raised the budget to 15,616 bytes under the
  same rule. The element pick under a box limit made the probe 15,440
  bytes.
- On 2026-12-03, Milestone 22 raised the budget from 17,664 to 18,432 bytes
  under the same rule. The event check of finding 95 and the list parts of
  finding 100 made the probe 18,220 bytes.
- On 2026-12-04, Milestone 20 raised the budget from 18,432 to 18,688 bytes
  under the same rule. The frame's Inspect state and the input listeners on
  `window` made the probe 18,473 bytes. Milestone 25 changes the probe at the
  same time in another workspace. Whichever of the two merges second measures
  the probe again and sets the budget.
- On 2026-12-04, Milestone 25 merged second and measured the built probe with
  both changes at 18,569 bytes. The budget stays 18,688 bytes under the same
  rule.
- The live presence plan states the older 11,264-byte budget. Whichever change
  lands second raises the budget again, under the same rule.

### 5. Which element features hosts get in this change

Chosen: **A**, on 2026-12-01, by Cal. This change adds element events, an
element pick, element markers, element highlight, and scroll to an element,
with the reference of decision 3. They follow the contracts of the instance
features. Effort: Large.

- Reason: the comments work then needs no Mokly code for element pins. It
  still adds its point fallback.
- Rejected: **B**, elements in the shell only, because later host features
  would need a release and a rebuild of each catalogue. **C**, hover and click
  events only, because under decision 2's F a click event can name another
  element than the selected one. **D**, markers later, because the comments
  work would then add viewer code for element markers. **E**, the reader's
  selection as an event only, because it gives no markers and no lasting
  reference.
- Left out: host-drawn pins over the stage, because only the viewer sees the
  pans, zooms, and scrolls, so such pins drift.
- The options check of 2026-11-30 raised this decision and recommended D.
- Decision 3 is part of this change, because element markers keep
  references.

### 6. How a private catalogue's element maps reach the viewer

Chosen: **D**, on 2026-12-01, by Cal. The viewer takes one optional host
transport for every file that it reads itself: element maps, comparison
documents, and previous versions. Mokly Cloud's app implements it with its
catalogue cookie. A read that answers 401 runs the access exchange once more
and repeats once, as the app's detail reads do. Without a transport, the
viewer's own reads keep omitting credentials.

- Reason: private maps, comparisons, and previous versions stay readable for
  the whole session, the host renews its own access, and the package holds no
  credential. It also works for an access that is not a cookie, such as a
  token.
- Rejected: **A**, change nothing, because most team-plan projects are
  private and would get no element inspection. **B**, a source for maps
  only, because private comparisons would stay broken. **C**, a credentials
  setting, because the viewer cannot renew the catalogue cookie, which lives
  300 seconds. **E**, maps in the entry details, because publications of
  released CLIs would stop loading until they are built again.
- Left out: a Mokly Cloud patch of the package's fetch, because it changes
  every request of the app. Maps inside the probe's messages, because they
  would come from an untrusted page.
- This applies option B of
  `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`,
  which Cal deferred on 2026-11-01. Its blocked-cookie question stays open.
- Private comparisons then work in the embedded viewer. So Mokly Cloud's
  overlay that says comparisons of private publications are unavailable goes,
  with its mockups and its test. The option text named that result. The web
  fonts of a private comparison still load without the cookie, because a
  document at the app origin loads its fonts in CORS mode.
- The options checks of 2026-12-01 raised this decision and moved the
  recommendation from C to D.

### 7. Which component decides whether a click selects an element

Chosen: **D**, on 2026-12-02, by Cal. The innermost component under the
pointer decides. A click selects the element under the pointer only when
that component is the selected component, or the component that holds the
selected element. Otherwise the click selects that component.

- Reason: it keeps the component-first click of decision 2 at every nesting
  level, with no remembered state.
- Rejected: the other options of the record below. Cal chose D without
  F's extension, so the rules of the hover, Escape, the owner chip, the
  path, and the pill for nested components and slot content are open.
  The decisions of option I of decision 8 settle them.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Implementation. The mockups of Milestone 1 found it on 2026-12-01, and the options check of the same day widened it.
- **Category:** Docs or spec.
- **Location:** decision 2 of this plan, the design section "Viewer", `docs/protocol/mokly-viewer-selection.md:111-112`, and `docs/protocol/mokly-comparison-tree.md:14-16`.
- **Background:**
  - Decision 2 says that a click on the selected component, or inside the component of the selected element, selects the element under the pointer. Otherwise a click selects the innermost component under the pointer.
  - Components nest. In the example, Welcome's Toolbar renders two Action components.
  - Components also hold slot content. Welcome passes a paragraph into the Toolbar's slot. The composed tree gives that paragraph to Welcome, the region that supplied it, but it sits inside the Toolbar on the page.
  - The first mockups read "a click on the selected component" as any click in its area. So with the Toolbar selected, a click on an Action's link skips the Action and selects the link.
- **Problem:** No rule says which component counts when components nest or hold slot content.
- **Impact if no action:** Milestones 2 and 8 cannot state the click rule, and a reader cannot predict a click without hover, which a phone lacks.
- **Root question:** When components nest or hold slot content, which component decides whether a click selects an element or a component?
- **Options:**
  - **A.** Clicks inside the owner of the selected element only, as the words of decision 2 read. A click elsewhere in an outer component selects that component again. Slot content stays undefined. Effort: Small.
  - **B.** Clicks inside the owner, or inside any component that holds the owner. A component that wraps a large area, such as a page frame, then keeps every click inside it on elements, which decision 2 rejected. Effort: Small.
  - **C.** Clicks inside the component that the reader selected before the first element. The viewer remembers that component, and the reader cannot see it. Effort: Medium.
  - **D.** The innermost component under the pointer decides. A click selects the element under the pointer only when that component is the selected component, or the component that holds the selected element. Otherwise the click selects that component. With the Toolbar selected, a click on an Action selects the Action, and the next click selects the Action's element. Effort: Small.
  - **E.** C with a visible scope. The entered component keeps a quiet outline while an element inside it is selected, and Inspect's path starts at it. It needs a second outline, new mockup states, and a change to the rule of one selection. Effort: Medium.
  - **F.** D, and one "holding component" for every element rule: the innermost component instance whose region holds the element on the page. The click rule, the hover, Escape, the owner chip, the path, and the pill all use it. The source still names the region that wrote the element, and the map keeps its owner region for decision 3. For slot content, the chip names the Toolbar while the source names Welcome's file. Effort: Small.
- **Left out:** A double-click, a sticky element mode until Escape, and a modifier key, because decision 2 rejected each. Rules that select another element than the one under the pointer, such as the next sibling, because decision 2 chose the element under the pointer.
- **Wider fix:** F. One measure serves every element rule at every nesting level.
- **Previous examples:** The innermost instance under the pointer wins for hover and click today (`docs/protocol/mokly-viewer-selection.md:111-112`).
- **Related:** Decision 2 holds the rule that this decision completes. Decision 8 asks what a click on a link does under the same rule. The mockups' hover and selected states change their first step under D, E, or F.
- **Recommendation:** F, after the options check. The first recommendation was B. F keeps the component-first click of decision 2 at every nesting level, settles slot content, needs no remembered state, and is Small.
- **Action:** ask the user, because each option completes the words of decision 2, which Cal answered, and the options trade one extra click against a hidden or visible scope.

### 8. What a click on a link does when it could select an element

Chosen: a new option **I**, on 2026-12-02, by Cal. The canvas gets two
modes.

- **Browse**, or View: the canvas acts as the page. It scrolls, and a click
  on a link follows the link. The panel shows how the views and screens
  show: the entry's title and state, its description, path, source,
  schemes, changed views, the screen that it varies, its related docs, its
  variants, its frames, and Highlight components.
- **Inspect**: the canvas digs into the page's layers and shows the details
  of components and elements. A Layers tab, as in other design tools,
  lists the layers of every element, and the tree expands as the reader
  clicks down. Inspect also shows the details of the selection, such as a
  component's props, size, box model, slots, and source, and its Props,
  Usage, and Components sections.
- Cal's words: "I'm thinking of basically having a split between inspect
  and view/browse mode - so browse would enable scrolling, clicking on
  links, inspect would dig into a pages layers and show detail info about
  the components, elements, etc." For Inspect: "a layers tab, like other
  design tools have, which shows the layers for every element, and so as
  you click down you see those elements expand". For Browse: "anything
  related to how views/screens show". His two screenshots showed today's
  component details for Inspect, and today's entry, variant, and frame
  sections for Browse.
- Reason: one mode for each intent removes the conflict between a click
  that selects and a click that follows a link.
- Rejected: options A to H of the record below, which keep one canvas mode
  and give each click a link rule.
- Design call (2026-12-02): no input kind on the wire, because the mode
  decides what a click does. H's wire change is not needed.
- The questions that option I leaves open are decisions 13 to 22.
  Numbers 10 to 12 name other items of the same conversation.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation. The options check of decision 7 found it on 2026-12-01, and a second options check of the same day widened it.
- **Category:** Docs or spec.
- **Location:** [`docs/protocol/mokly-viewer-selection-canvas.md:17-21` at commit `4c5c924`](https://github.com/mokly-ai/mokly/blob/4c5c924052c12efe6facd36ce1518548d432a44e/docs/protocol/mokly-viewer-selection-canvas.md?plain=1#L17-L21) (the link rule that this decision replaced), `packages/viewer/src/shell/use_canvas_clicks.ts:48-81` (`useCanvasClicks`, the click handler that `useCanvasSelection` installs, which restores the selection when the click follows a link), `packages/frame/src/probe/runtime.ts:146-174` (`activate`), `examples/basic/src/components/action/action.mokly.tsx:63-81`.
- **Background:**
  - In Inspect, a click that follows a link in a frame opens the link's destination and selects nothing. The viewer puts the earlier selection back.
  - A host pick intercepts clicks before product links (`docs/protocol/mokly-frame-adapter.md:145-146`).
  - Many components and elements are links or sit inside links. Each Action of the example's Toolbar is a link to Details, and the mockups draw that link as the selected element.
  - Under decision 2, a click outside every component selects its element at once, so a link outside every component, such as "Read about roles" on the invite screen, would stop following.
  - One frame handler takes pointer clicks, Enter, Space, and modified and middle clicks. Enter fires its click at the frame's top-left corner. Tests require Enter and modified clicks on frame links to keep working.
  - On a touch screen, only a tap on the empty canvas clears a selection.
- **Problem:** No rule says whether a click on a link selects or follows the link, when decision 2 says that the click selects.
- **Impact if no action:** A reader cannot select a component or an element that a link covers, and the mockups' main state cannot be reached by clicks.
- **Root question:** In Inspect, how does a reader select a component or an element that a link covers, and still follow links by mouse, touch, or keyboard?
- **Options:**
  - **A.** Links keep following everywhere. A reader selects a link only through the Selection section: the path, the children, and the Elements row. Effort: Small.
  - **B.** Where a click would select an element under decision 2, it selects and does not follow a link. Elsewhere, links follow. Links outside every component then stop following, and under decision 7's D or F no click selects a component that a link covers. Effort: Medium.
  - **C.** While anything is selected, a click on a link selects and does not follow it. With nothing selected, links follow. This is a mode, which decision 2 rejected for its own option C. Effort: Medium.
  - **D.** B, and a click on the selected link follows it. It keeps B's problems. Effort: Medium.
  - **E.** In Inspect, a click on a link never follows it. The Selection section names the destination and opens it. Every reader's first click on a link changes, against the reason of decision 2. Effort: Medium.
  - **F.** One component scopes the rule: the selected component, or the component that holds the selected element, or the whole frame for an element outside every component. Inside that scope, no click follows a link, and a click selects under decisions 2 and 7. Elsewhere, and while nothing is selected, a click on a link follows it, as today. With the Toolbar selected, a click on an Action selects the Action, and the next click selects its link. The scope has no outline; only the pill and the Selection section name it. A component that a link covers, which no other component holds, needs a first click on a plain element. Effort: Medium.
  - **G.** F, and a follow button for a selected link, or for anything selected inside a link. The button names the destination and follows the link, in the Selection section and on the compact pill. A phone reader then follows such a link with two taps. It adds controls, copy, and mockup states. Effort: Medium.
  - **H.** The wider fix, with any option from B to G. The frame reports each activation once: its input kind, its instance and element, and its link. One viewer function turns it into one outcome: select, follow, open a new tab, or answer a pick. Enter, Space, and modified and middle clicks keep following. Effort: Medium.
- **Left out:** A modifier key, because modified and middle clicks keep opening a new tab under every option. Highlight components as the link mode, a long press, and a reader setting, because decision 2 rejected modes and hidden gestures.
- **Wider fix:** H. Every option except A needs the input kind on the wire, and H puts one outcome for each activation in one place, in place of a click and a navigation event that two viewer hooks pair today.
- **Previous examples:** A host pick and Highlight components already cancel links before navigation. The pick test runs both in the frame and in the viewer.
- **Related:** Decision 7 sets which component counts. Decision 2 holds the click rule.
- **Recommendation:** F, built with H, after the options check. The first recommendation was B. F lets a click select a component that a link covers, keeps links outside every component following, and needs no mode. H keeps keyboard and modified clicks on links working.
- **Action:** ask the user, because each option except A changes the link rule of the canvas selection contract, and A leaves links unselectable by a click.

### 9. How a broken element map is kept from showing wrong details

Chosen: **E**, on 2026-12-02, by Cal. The element map page lists the rules
of a valid map once. The viewer's map reader and a Rust reader in
`mokly-model` both check them, and one corpus of broken maps and of the
core's real output runs against both readers.

- Reason: one rule list and one corpus protect both readers, so a broken
  map costs only its element details in the viewer and only its references
  on a server.
- Rejected: options A to D of the record below. Option F, the parent links
  in the runtime checksum, was not chosen.
- Review item 44 of the core maps branch follows this answer: `align` gets
  a map that the Rust reader checked
  ([its follow-up item at commit `96906d35b`](https://github.com/mokly-ai/mokly/blob/96906d35be6e3f3d2c3fa23d9bda55b711b26635/plans/follow-ups/alignment-invalid-owner-gives-certain-match.md)).
- The record of the question follows.

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium.
- **Source:** Implementation. Milestone 2 found it on 2026-12-01, and the options check of the same day widened it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-element-map.md`, sections "Format" and "Reads", `docs/protocol/mokly-element-references.md`, `docs/protocol/mokly-viewer.md:48-57`, and the map reader TODO of Milestone 7.
- **Background:**
  - The viewer checks only the version of the index and the details. The recorded decision says that no viewer checks their content, because a check in every viewer either ships the core's readers or keeps a second copy of the rules that drifts (`docs/protocol/mokly-viewer.md:48-57`). The receiver check of the read model is not built yet.
  - Two components read maps: the viewer, for element details, and the alignment crate of decision 3, on a host server such as Mokly Cloud's.
  - A map row points to its parent, its region, and its strings by number. A parent that points at itself, or at a later row, can loop a walk up the path without end.
  - The map declares its element count and tag checksum, and the runtime check sends these declared values to the frame. Rows that contradict them pass the check.
  - A map read has no size limit, but the host transport contract says that the viewer checks the size limit of each read's contract.
  - The frame already checks the references and the parent order of the usage ranges before it uses them (`packages/frame/src/probe/metadata.ts:23-73`).
- **Problem:** No rule says what a component does with a map of the supported version that breaks the format's rules.
- **Impact if no action:** A broken map can show wrong element details, loop a walk up the path, or fail more than its own element details.
- **Root question:** What stops an element map of the supported version that breaks the format's rules from showing wrong details, or from failing more than its own element details, in each component that reads maps?
- **Options:**
  - **A.** Check nothing, as for the index and the details. A broken parent can loop a walk, and rows can contradict the declared count and checksum. Effort: Small.
  - **B.** The viewer's map reader checks what the viewer follows: the shapes and the size limit, the row count, that every number points inside its table, that every parent comes before its child, that the count and the checksum match the rows, and that the region table matches the view's usage records. A failed check makes element details unavailable for that document key, and the viewer keeps the failure for the key, as it keeps a 404. The recorded no-check rule of `docs/protocol/mokly-viewer.md` then names the read model only. Effort: Small.
  - **C.** Mokly Cloud's receiver checks each map at upload. The receiver check that it would extend is not built, it rejects a whole upload for one optional file, and Serve gets no check. Effort: Medium.
  - **D.** Tolerant reads with no content check. The viewer reads the map through accessors that never throw: a number outside its table reads as no value, and a parent that is not below its child reads as no parent. The viewer computes the count and the checksum from the rows, and the map drops both fields. A broken `id`, `class`, or source then shows as no value, which is a wrong detail. Effort: Small.
  - **E.** B in every component that reads maps. The element map page lists the rules of a valid map once. B's reader in the viewer checks them for the viewer, and a Rust reader in `mokly-model` checks them before the alignment crate uses a map; a pair with a failed map follows no reference. One test corpus of broken maps and of the core's real output runs against both readers, so the two copies cannot drift without a failed test. A receiver can run the Rust reader at upload later, as in C. Effort: Medium.
  - **F.** The runtime checksum also covers each element's parent number. A wrong parent link, or a script that moves an element under another parent, then fails the runtime check. It combines with B, D, or E, and costs a few probe bytes. Effort: Small.
- **Left out:** The core's Rust readers in the browser as WebAssembly, because Cal rejected them on 2026-11-03 for their size and Mokly Cloud's content security policies block WebAssembly. A TypeScript check generated from the Rust rules, because E's shared corpus finds the same drift for less work. A check by the core of its own output, because Cal chose on 2026-11-03 that the core does not check its output before it writes it. A map digest in the index, because a writer that writes a broken map also writes its digest.
- **Wider fix:** E. One rule list that every map reader checks, with one shared corpus, still holds when the format gains a field or a new reader appears.
- **Previous examples:** The recorded no-check decision of `docs/protocol/mokly-viewer.md:48-57`. The frame's check of the usage ranges at `packages/frame/src/probe/metadata.ts:23-73`.
- **Related:** Decision 3: the alignment crate reads maps on a host server. Milestone 7 builds the viewer's reader, and Milestone 9 built the Rust reader with its version gate. Review item 44 of the core maps branch, an invalid owner that can produce a match, follows this answer: with E it applies E's Rust reader, with B or C a Rust reader that checks the map rules and gives `align` a checked map, and with A or D a tolerant rule: a region pair with a broken row gives no certain result, and a broken row gets its owner's result.
- **Recommendation:** E, after the options check. The first recommendation was B. For a little more work than B, one rule list and one corpus protect both readers, so a broken map costs only its element details in the viewer and only its references on a server. F adds the parent links to the runtime check at small cost.
- **Action:** ask the user, because B and E add a rejection rule that no requirement covers, and they narrow the recorded no-check decision of the viewer.

### 13. No control switches between Browse and Inspect

Chosen: **A**, on 2026-12-03, by Cal. The right panel's tabs are the
switch: Browse, Inspect, and Changes. The selected tab sets what a click does
and what the panel shows. An entry without inspection shows Browse alone. On a
phone, the dock names the tab, and the sheet's strip switches it.

- Reason: it keeps the contract that the selected tab sets what a click does,
  and it reuses the tab strip and the dock with one new label. One control
  for the mode and the panel leaves no state in which the canvas and the
  panel disagree.
- Rejected: the other options of the record below. Changes stays a third
  state, so D's two tabs do not apply.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design. The brainstorm of option I of decision 8 raised it on 2026-12-02. The options check of 2026-12-02 ran on it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-viewer-selection-canvas.md:14-23`, `docs/protocol/mokly-component-inspector-design.md:5-40`, `docs/protocol/mokly-shell-device-chrome.md:144-156`, `packages/viewer/src/shell/right_panel.tsx`, `packages/ui/src/panel-tabs/panel-tabs.tsx`, and `packages/ui/src/canvas-dock/canvas-dock.tsx`.
- **Terms:**
  - **Compact layout:** the shell's layout below 900px. It shows one frame, a dock of controls at the bottom, and each panel as a bottom sheet.
  - **Dock:** the group of controls at the bottom of the compact layout: Catalogue, the selected tab's name, and Fit.
- **Background:**
  - The right panel's head is a strip of text tabs: Inspect, and Changes where the entry has it.
  - The selected tab already sets what a click on a frame does. Inspect selects, and Changes selects nothing.
  - On a phone, the dock names the selected tab and opens the panel sheet. The sheet's strip switches the tab.
  - Decision 8 chose two modes, each with its own panel content. It did not choose the control.
  - All options assume that the mode sets the click and the panel content, and that one mode covers the whole canvas, as decision 8 records.
  - Options A to C also assume that Changes stays a third state, as the inspector design says. D drops that assumption.
- **Problem:** No rule says how a reader switches between Browse and Inspect, or how the reader sees which mode is on.
- **Impact if no action:** Option I cannot be drawn, documented, or built, because every part of it hangs on the switch.
- **Root question:** How does a reader choose between using the page, inspecting it, and comparing it, and see which one is on, also on a phone?
- **Options:**
  - **A.** The right panel's tabs are the switch: Browse, Inspect, and Changes. The selected tab sets what a click does and what the panel shows, as it does today for Inspect and Changes. An entry without inspection shows Browse alone. On a phone, the dock names the tab, and the sheet's strip switches it. It needs one new label and no new control. Effort: Medium.
  - **B.** A canvas control beside the zoom pill, and in the dock on a phone, switches between Browse and Inspect. The panel follows it, and Changes stays a tab. A rule must say what the control does while Changes is selected. It adds a control, copy, and a second state that can disagree with the tab. Effort: Large.
  - **C.** A, and the phone's dock also holds a Browse and Inspect switch, so a phone reader changes the mode with one tap. The dock grows to four controls on a 390px screen, with new copy and mockup states. Effort: Medium.
  - **D.** Two tabs, Browse and Inspect. Where the entry has Changes, Browse also holds today's Changes content: the stepper, the host slot, Compared, the compare modes with Current first, and the details. The canvas shows the chosen compare mode while Browse is selected. This reads Cal's "a split between inspect and view/browse mode" as two modes in all, and it removes one state. It drops the assumption that Changes stays a third state, which `docs/protocol/mokly-component-inspector-design.md:11-19` gives a tab of its own. The click reason of that tab is gone, because Browse also selects nothing. Browse grows long on a changed entry, Mokly Cloud's check moves with the `changesStart` slot, and the Changes tab on `origin/main` goes. Effort: Large.
- **Left out:**
  - A one-shot picker that ends after each selection, as in browser developer tools, because decision 2's second click needs Inspect to stay on.
  - A held key that inspects while it is pressed, because decision 2 rejected hidden gestures, and a touch screen has no keys.
  - A switch in the top bar, because its middle column is a host slot. The shell design also says that the standalone bar has no preview mode switch (`docs/protocol/mokly-shell-design.md:132-133`).
  - A toggle beside the tabs in the panel's head, because A gives the same place with one control.
  - A switch in the section head on the canvas, because B already puts a control on the canvas. The section head also moves with pan and zoom.
  - A keyboard shortcut alone, because a phone has no keyboard. A key can join any option later.
- **Wider fix:** A. One control for the mode and the panel leaves no state in which the canvas and the panel disagree.
- **Previous examples:** The selected tab sets the click today, in `docs/protocol/mokly-viewer-selection-canvas.md:14-23`. Decision 2 rejected a canvas control on 2026-12-01, because it added a mode.
- **Related:** Decision 22 names the new tab. Decision 18 sets the tab of a full page load. Decision 14 places the Layers tab, which shows in Inspect. Decision 19 sets what the wheel does in Inspect.
- **Recommendation:** A. It keeps the contract that the selected tab sets what a click does. It reuses the tab strip and the dock with one new label. D is the option if Cal meant two modes in all.
- **Action:** ask the user, because A changes the right panel's tab strip, which the inspector design fixes as Inspect and Changes. Decision 8 did not choose the control.

### 14. The Layers tree has no place yet

Chosen: **B**, on 2026-12-03, by Cal, not the recommended A. The Layers tree
is the top part of Inspect in the right panel, above the Selection section, in
its own scroll region. The catalogue stays in view at the left. The tree
takes the panel's full width, 312px, or 284px below 1180px. It shares the
panel's height with the details below it. On a phone, the panel sheet holds
both: the tree at its top and the details below it.

- Reason: the catalogue, the tree, and the details all stay in view. The
  record weighed the catalogue's visibility against the tree's room, and B
  keeps the catalogue.
- Rejected: **A**, the recommendation, a tab of the left panel beside the
  catalogue, under which the catalogue hides while Layers shows. The other
  options of the record below.
- The design section "Browse and Inspect" follows B. Its design calls of
  2026-12-03 settle the questions that B leaves open.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design. The brainstorm of option I of decision 8 raised it on 2026-12-02. The options check of 2026-12-02 ran on it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-shell-design-navigation.md:7-31`, `docs/protocol/mokly-shell-canvas-stage.md:15-20`, `docs/protocol/mokly-shell-device-chrome.md:110-166`, and `packages/ui/src/catalogue-navigation/catalogue-navigation.tsx`.
- **Terms:**
  - **Components section:** Inspect's folded section that lists the instances of one frame's view as a tree by owner. It is on `origin/main`.
- **Background:**
  - The catalogue panel floats at the left. It is 252px wide, or 224px below 1180px, and the reader resizes it from 192px to 480px. Its head holds the title `Catalogue` and `Collapse all`.
  - The navigation design kept that resize because "a deep tree needs the width".
  - The right panel floats at the right. It is 312px wide, or 284px below 1180px. A new selection scrolls Inspect to its Selection section.
  - On a phone, each panel opens as a bottom sheet, one at a time.
  - Figma, Penpot, and Framer keep their layers at the left.
  - Mokly Cloud's site calls its docs section tree the Layers panel and draws it at the left, with an Inspect panel at the right. That tree is the site's page tree, which matches the catalogue (`docs/protocol/cloud/site-docs-layout.md:3-6`). So the site has one tree at the left, not two.
  - All options assume one tree for one frame's page, drawn by `@mokly/ui`, while Inspect is selected. Decision 8 and the product rules of `AGENTS.md` give these.
  - Every option needs a new protocol page for the tree, the label `Layers`, and new mockup states.
- **Problem:** Decision 8 chose a Layers tab, but no rule says where the tab lives.
- **Impact if no action:** The mockups cannot draw the tree, and readers get no Layers tab.
- **Root question:** Where does a reader in Inspect see a page's layers together with the canvas, the selection's details, and the catalogue, on a wide screen and on a phone?
- **Options:**
  - **A.** A tab of the left panel beside the catalogue: Catalogue and Layers. The Layers tab shows while Inspect is selected. In Inspect, the panel shows the tab that the reader last chose there, the catalogue at first. The tree and the details show at the same time, and the tree gets the left panel's width. The catalogue hides while Layers shows. On a phone, the catalogue sheet holds both tabs behind the dock's Catalogue control. It also needs a tab strip in the catalogue panel's head and a new section of the navigation design. Effort: Medium.
  - **B.** The top part of Inspect in the right panel, above Selection, in its own scroll region. The catalogue stays in view. The tree gets 312px and shares the panel's height with the details. On a phone, the panel sheet holds both. Effort: Medium.
  - **C.** A fourth tab of the right panel, Layers, beside Inspect. A click selects in both tabs. The tree and the details never show at the same time. On a phone, the panel sheet has four tabs. Effort: Small.
  - **D.** In Inspect, the left panel stacks the catalogue above the tree, as Figma and Penpot stack their page list above their layers. The catalogue folds to its head, and a split sets the two heights. The tree, the catalogue, and the details all stay in view. Each tree gets only part of the height, and the panel needs a fold, a split, and new mockup states. On a phone, the catalogue sheet holds both. Effort: Medium.
  - **E.** In Inspect, the left panel shows the tree in place of the catalogue. Browse and Changes show the catalogue. No tab strip is needed. In Inspect the catalogue is out of reach except through search, and the dock's Catalogue control must open Layers. Effort: Medium.
  - **F.** The tree replaces the Components section as the last folded section of Inspect. It changes the least layout, and it is where Cal's first screenshot shows Components. A new selection scrolls Inspect to Selection, away from the tree's open path. It fits only an answer to decision 15 that removes the Components section. Effort: Medium.
- **Left out:**
  - A third floating panel, because two panels at the left leave little canvas between 900px and 1180px. At 900px, panels of 224px, 224px, and 284px leave about 140px of canvas.
  - The host's side panel slot, because the tree is viewer chrome, not host content.
- **Wider fix:** None. The item chooses one place, and no class of defect follows from the choice.
- **Previous examples:** `docs/mockups/src/screens/design/site/parts/docs_navigation.tsx` draws the site's Layers panel at the left, and `docs-inspect.tsx` draws its Inspect panel at the right. `docs-sheet.tsx` opens the Layers panel as a sheet on a phone. That Layers panel is the site's page tree, not a second tree beside a catalogue.
- **Related:** Decision 13 sets the mode that shows the tab. Decision 15 asks whether the Selection section keeps its own path, which matters most when the tree sits in another sheet on a phone. F needs an answer to decision 15 that removes the Components section. Decision 17: under its B, Escape follows the tree wherever the tree lives. Decision 19: under its B and C, the Layers rows become the main way to content below the fold.
- **Recommendation:** A. The tree and the details show together, and the left panel's resize suits a deep tree. D is the option if Cal wants the catalogue to stay in view.
- **Action:** ask the user, because each place trades the catalogue's visibility against the tree's room, and no option is clearly best.

### 15. Two trees and a path would overlap

Chosen: **C**, on 2026-12-03, by Cal. The Layers tree replaces both the
Components section and the keyboard path. Inspect keeps Selection, Props, and
Usage. The tree's head takes the Components count line and its waiting and
unavailable states, so it needs no new copy.

- Reason: one tree in one shape serves the pointer, the keyboard, and the
  overview, and it cannot drift into two shapes.
- Rejected: the other options of the record below.
- A design call of 2026-12-03 in the design section "Browse and Inspect"
  settles the highlight's nested focus: the selection takes over that focus.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design. The brainstorm of option I of decision 8 raised it on 2026-12-02. The options check of 2026-12-02 ran on it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-component-explorer.md:115-153`, `docs/protocol/mokly-viewer-element-selection.md:99-112`, `docs/protocol/mokly-component-inspector-design.md:62-65` and `:96-103`, `packages/ui/src/instance-tree/instance-tree.tsx`, and `packages/viewer/src/shell/workspace_instances.tsx`.
- **Terms:**
  - **Components section:** Inspect's folded section that lists the instances of one frame's view as a tree by owner, after a count line. It is on `origin/main`.
  - **Keyboard path:** the planned buttons of the Selection section: the path from the component to the element, the element's children, and a component's Elements row. It is not built.
- **Background:**
  - Cal's first screenshot lists the Components section among Inspect's parts.
  - The Layers tree lists the same instances, and their elements too.
  - The Components section nests instances by the region that wrote them. A tree in the page's shape nests them where they sit on the page. The two differ for slot content.
  - The keyboard path exists because no other keyboard route to an element existed, as the design call of 2026-11-30 says. The Layers tree gives one.
  - The tree's default depth shows the outermost components, as the Components section shows its top instances today.
  - All options assume that the Selection section keeps the details of the selection, as Cal's screenshot shows.
- **Problem:** With the Layers tree, Inspect would hold two trees and a path that show the same structure in two shapes.
- **Impact if no action:** Readers meet two trees that disagree for slot content, and the milestones build both.
- **Root question:** How does a reader see a view's components and elements, and move between them by pointer, keyboard, and touch, once Inspect has a Layers tree?
- **Options:**
  - **A.** Keep all three: Layers, the Components section, and the keyboard path. Effort: Large.
  - **B.** Layers replaces the keyboard path. The Components section stays. Effort: Medium.
  - **C.** Layers replaces both. Inspect keeps Selection, Props, and Usage. The tree's head takes the Components count line and its waiting and unavailable states, so it needs no new copy. Effort: Medium.
  - **D.** Layers replaces the Components section. The Selection section keeps its path and its children as buttons, which a phone reaches without the tree's sheet. It keeps the path for the phone, so it drops the assumption of the design call of 2026-11-30 that the path serves only the keyboard. Effort: Medium.
  - **E.** C, plus a Components-only switch at the tree's head that hides the element rows. The tree then also reads as today's Components section, at every depth. It needs a control, its copy, and a mockup state. Effort: Medium.
- **Left out:** None. The options check brought back the Components-only switch as E. At its default depth, the tree shows a nested component only below its elements, so the depth does not replace the switch.
- **Wider fix:** C. One tree for every view of the structure cannot drift into two shapes.
- **Previous examples:** The keyboard path design call of 2026-11-30 in the design section "Viewer". The owner rule of the Components section in `docs/protocol/mokly-component-explorer.md:115-133`.
- **Related:** Decision 14: with Layers at the left, D keeps a phone's way up inside the panel sheet. Decision 14's F needs C, D, or E. Decision 16 sets the tree's shape for slot content, and under its C the tree and the Components section agree. Decision 17: under its B, Escape follows the tree. The open note on the highlight's nested focus, in the design section "Browse and Inspect", applies under C.
- **Recommendation:** C. One tree in one shape serves the pointer, the keyboard, and the overview. E is the option if Cal wants to keep the component list that his screenshot shows.
- **Action:** ask the user, because C deletes the Components section, which is on `origin/main` and which Cal listed among Inspect's parts. C also drops the keyboard path that the element selection page requires.

### 16. No rule names the component of slot content

Chosen: **B**, on 2026-12-03, by Cal. The holding component is the
component of an element everywhere, as decision 7's D already uses it for the
click. The chip and the pill name the Toolbar for Welcome's paragraph. The
source line names Welcome's file when the element has its own source line,
and a slot row in the tree names Welcome as the writer. React slot content
has no own line, so its source falls back to the holder's invocation.

- Reason: the chip, the pill, and the tree then name the component whose
  elements the next click selects.
- Rejected: the other options of the record below.
- B is the F extension of decision 7, which Cal did not choose on
  2026-12-02. Decision 17's C uses the same holding component for Escape.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design. The brainstorm of option I of decision 8 raised it on 2026-12-02, as the first root question of its item 16. The options check of 2026-12-02 ran on it, and a second options check of the same day read it after the split.
- **Category:** Docs or spec.
- **Location:** decision 7 of this plan, `docs/protocol/mokly-viewer-element-selection.md:13-20` and `:114-121`, `docs/protocol/mokly-component-inspector-design.md:105-117`, and `docs/protocol/mokly-component-usage-records.md:19-22`.
- **Terms:**
  - **Slot content:** markup that a screen or a component passes into another component's slot. Welcome passes a paragraph into the Toolbar's slot.
  - **Holding component:** the innermost component whose region holds an element on the page. For Welcome's paragraph, it is the Toolbar.
  - **Writer:** the region that wrote an element, which the map records as the element's owner region. For Welcome's paragraph, it is Welcome.
- **Background:**
  - Decision 7 chose D: the innermost component under the pointer decides the next click. That rule uses the holding component.
  - The chip, the compact pill, and the path of the Selection section name the component that an element belongs to. The writer and the holding component differ for 11.2% of the elements of the example's product views (52 of 465), and for 28.0% of the design mockups' elements (28,599 of 102,125). One view reaches 48%.
  - The element selection page says that an element belongs to an instance when its owner region is a region of that instance (`docs/protocol/mokly-viewer-element-selection.md:15-16`). It does not say whose region a slot region is.
  - The slot key comes from the receiving instance (`docs/protocol/mokly-component-usage-records.md:21-22`). So the docs leave the choice open, and the writer is one reading, not today's rule.
  - Decision 7 records that these rules stay open for nested components and slot content, for the decisions of option I to settle.
  - All options keep D's click rule and the map's owner region for decision 3. A source line still names the file that wrote the element.
  - A slot row needs new copy, such as `children · from Welcome`, and a mockup state. Each option changes sections of the element selection page.
- **Problem:** For slot content, the chip can name Welcome while the next click acts inside the Toolbar. No rule says which component the reader sees as the component of slot content. The answer also sets where the path starts and where Escape goes from slot content, because both rules use the same "belongs to".
- **Impact if no action:** The docs cannot state the chip, the pill, or the tree's shape for these elements. A reader cannot predict them.
- **Root question:** When an element sits in another component's slot, which component does the reader see as its component: the writer or the holder?
- **Options:**
  - **A.** The writer, which is one reading of the element selection page. The chip and the pill name Welcome for its paragraph. The tree follows the page, and a slot row names the writer. The chip can name another component than the one whose elements the next click selects. A also needs a change to the Terms of the element selection page, because under the writer reading Welcome's slot region is neither an instance's region nor the entry's, and the click rules do not cover a click on Welcome's paragraph while the Toolbar is selected. Effort: Small.
  - **B.** The holding component everywhere, as D already uses it for the click. The chip and the pill name the Toolbar for Welcome's paragraph. The source line names Welcome's file when the element has its own source line, and a slot row names Welcome as the writer. React slot content has no own line, so its source falls back to the holder's invocation, which is in the writer's file only for a direct slot. The chip then names another owner than Changes and the Components section use for the same element. This is decision 7's F extension, which Cal did not choose on 2026-12-02, now with a tree that shows the page's nesting. Effort: Small.
  - **C.** The writer everywhere, as the Components section and the comparison use it. The tree nests slot content under its writer, not where it sits on the page. The tree then differs from what the reader sees on the canvas. C still needs a rule for slot content that the entry wrote, because the entry has no component row. Effort: Medium.
  - **F.** B without the slot row. The tree nests slot content under its parent on the page, and only the source line names the writer. It saves the copy and a mockup state. The tree no longer shows that the content came from another region. It drops the slot row, which a design call of the brainstorm added and no requirement needs. Effort: Small.
  - **G.** F, plus one line under the Selection head for slot content that names the slot and its writer, such as `children · from Welcome`. The writer then shows where the reader reads the source, also while the Layers tab is hidden, on a phone, and for React content without its own source line. React DevTools lists "rendered by" beside its tree in the same way. It reuses the copy of B's slot row and changes the planned mockup state "Slot content selected". The tree no longer marks where slot content starts. The second options check of 2026-12-02 added it. Effort: Small.
- **Left out:**
  - Rules that depend on the reader's earlier clicks, because decision 7 chose no remembered state.
  - No chip for slot content, because the chip is the quick way to the component.
  - Both names in the chip, because G gives the writer's name without a chip that names a component it does not select, and without a longer pill on a 390px screen.
  - A rule by the writer's kind, because the chip would then depend on who wrote the content, which the canvas does not show.
  - The slot as the chip, such as `Toolbar › children`, because a chip selects what it names, and the canvas selects only a frame, an instance, or an element.
  - Options D and E of the options check, because each paired a chip rule with an Escape rule. After the split, D's chip rule is A's, and E's chip rule is B's. Decision 17 holds their Escape rules.
- **Wider fix:** B. One measure for every rule that names a component keeps the chip, the pill, and the tree in step with D's click rule.
- **Previous examples:** Decision 7's option F of 2026-12-01. The ownership rule of the comparison in `docs/protocol/mokly-comparison-tree.md:14-18`.
- **Related:** Decision 17 holds the second root question of the same brainstorm item, and under its B, Escape follows the tree that this decision shapes. Decision 15: the tree's shape follows this decision, and under C the tree and the Components section agree. The design section "Browse and Inspect" has an open note on the nesting of a frame without element details. Only the nesting of the usage ranges on the page matches B.
- **Recommendation:** B. The chip, the pill, and the tree then name the component whose elements the next click selects, and the slot marker itself names the Toolbar's region. G is the option if Cal wants the writer beside the details instead of in the tree. A second options check of 2026-12-02 kept B.
- **Action:** ask the user, because B is decision 7's F extension, which Cal did not choose on 2026-12-02. No requirement says which component slot content belongs to.

### 17. Escape from a nested component is undecided

Chosen: **C**, on 2026-12-03, by Cal. From a nested component, Escape
selects the component that holds it, under decision 16's measure. From an
outermost component, it clears the selection. The element steps of decision 2
stay. The rule needs no map, because the usage ranges give the holding
component.

- Reason: a reader climbs out of every nested component in fewer presses.
  From a nested component, C needs a median of 1 press to clear on the
  example's product views, where B needs 5.
- Rejected: the other options of the record below. Option E, a step to the
  frame on a variant set, was not chosen with C.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design. The brainstorm of option I of decision 8 raised it on 2026-12-02, inside its item 16. The options check found a second root question in that item, so the item split in two. The options check of 2026-12-02 ran on it, and a second options check of the same day read the split, with its option C.
- **Category:** Docs or spec.
- **Location:** decision 7 of this plan, `docs/protocol/mokly-viewer-element-selection.md:62-70`, `docs/protocol/mokly-viewer-selection-canvas.md:32-34`, and `packages/viewer/src/shell/canvas_selection.ts`.
- **Background:**
  - Escape steps up one level, as decision 2 chose. On an element it selects the parent element, and on a top element of its component's region it selects that component.
  - On a selected component, Escape clears the selection, also on a component inside another component. The canvas selection contract and the element selection page state this rule.
  - Decision 7 records that Escape for nested components and slot content stays open, for the decisions of option I to settle.
  - The Layers tree of option I draws each component row inside the element rows of the component that holds it.
  - All options keep the element steps of decision 2.
- **Problem:** From an element, Escape steps up, but from a component inside another component, it clears the selection. With the Layers tree, no rule says whether Escape climbs from a nested component.
- **Impact if no action:** The docs and the shell keep a rule that decision 7 left open. A keyboard reader on a nested component then loses the selection where the tree shows a parent row.
- **Root question:** What does Escape select after a selected component, at any depth: the element that holds it on the page, the component that holds it, its frame, or nothing? The second options check wrote this question, because B also changes Escape on an outermost component, and on a variant set the frame is a level above the component.
- **Options:**
  - **A.** Keep today's rule: Escape from any selected component clears the selection. A keyboard reader moves up from a nested component only through the tree, or through the Components section where decision 15 keeps it, because a component's chip opens its component page. This is the Escape of options A and E of the brainstorm item. Effort: Small.
  - **B.** Escape selects the parent row of the Layers tree at every level, and it clears only at the top. It must skip a slot row, because the selection cannot hold a slot. From a nested component it selects the parent row, which is usually an element of the outer component. From an outermost component it climbs through the screen's elements and the renderer's wrappers: in Welcome, Escape on the Toolbar clears on the fourth press. This is the Escape of options B and D of the brainstorm item. Effort: Small.
  - **C.** From a nested component, Escape selects the component that holds it, under decision 16's measure. From an outermost component, it clears the selection. A reader climbs the components in fewer presses, but Escape skips the element rows between two components. It needs no map, because the usage ranges give the holding component. Effort: Small.
  - **D.** B inside components only. From a nested component, Escape selects the parent row. From an outermost component, it clears, as today. It adds one exception to the tree's order, and the screen's elements around a component are reached by a click or by the tree. The second options check of 2026-12-02 added it. Effort: Small.
  - **E.** On a variant set, the Escape that would clear selects the frame instead, and the next Escape clears. It joins A, B, C, or D. Props keeps the frame's variant, and the compact layout keeps showing its one frame. It costs one more press on a component page and changes the Escape rule of the canvas selection contract. The second options check of 2026-12-02 added it. Effort: Small.
- **Left out:**
  - The Escape of the brainstorm item's option C, from slot content to its writer, because that is an element step, which decision 16's C sets under every option here.
  - Rules that depend on the reader's earlier clicks, because decision 2 chose "up one step" in the page's structure, and a step back in history is hidden from the reader.
  - Separate keys for "step up" and "clear", because decision 2 gave the step up to Escape, a click on the empty canvas clears, and the tree's arrow keys give a second step size.
- **Wider fix:** C, after the second options check. A step on the kinds that the canvas selects holds whatever rows the tree gains. B's step on the tree's rows already meets a row that selects nothing, the slot row. The first draft named B.
- **Previous examples:** The design call of 2026-12-01 in the design section "Viewer": Escape follows the path that the Selection section draws. Decision 7's option F of 2026-12-01.
- **Related:** Decision 16 holds the first root question of the same brainstorm item: it shapes the tree that B follows, and C's "component that holds it" is its measure. Decision 15: under its C, the Layers tree replaces the path that Escape follows today. Decision 14: under B, Escape follows the tree wherever the tree lives. On a frame without element details, B and C climb component rows in the order of the open note "nested from its usage". The open note on the active frame, in the design section "Browse and Inspect", applies to every step-up Escape.
- **Recommendation:** C, changed from B by the second options check. Under decision 7's D, the first click selects the innermost component, so Escape usually starts on a nested component. From there B needs a median of 5 presses to clear on the example's product views and 11 on the design mockups, and C needs 1 and 2, while it still climbs out of every nested component. B is the option if Cal wants Escape to follow the tree row by row, and E can join C.
- **Action:** ask the user, because C changes the built rule that Escape clears a selected component. Decision 7 left Escape for nested components to Cal.

### 18. A full page load opens Inspect

Chosen: **A**, on 2026-12-03, by Cal. A full page load opens Browse. A route
that names an instance opens Inspect, and an honoured comparison intent opens
Changes. In-shell navigation keeps the selected tab when the destination has
it.

- Reason: a reader first sees what the entry is and uses the page, and a Used
  by link still opens Inspect.
- Rejected: the other options of the record below. E and F, a viewer prop and
  an address query for the first mode, were not chosen, so the mode stays out
  of every public input.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design. The brainstorm of option I of decision 8 raised it on 2026-12-02. The options check of 2026-12-02 ran on it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-viewer-shell-state.md:41-55`, the bullet **Panel** of the section "Shell Tree And State", and `docs/protocol/mokly-component-inspector-design.md:27-34`.
- **Background:**
  - Today a full page load selects Inspect. In-shell navigation keeps the selected tab when the destination has it.
  - An honoured comparison intent selects Changes, because only Changes shows the comparison.
  - Under option I, Browse holds the entry's title, description, Variants, and Frames. Inspect holds the selection.
  - All options keep the links and intents that select a tab, as the explorer contract and the inspector design say.
  - Options A to F keep the tab across in-shell navigation, as the selection contract says. G drops that assumption.
  - Options A to D and G keep the mode out of every public input, as a design call of the brainstorm says. E and F drop that assumption.
  - No option needs new copy. C needs a new stored preference.
- **Problem:** No rule says which mode a full page load opens, now that the entry's details live in Browse.
- **Impact if no action:** A reader can open on an empty Selection hint, with the entry's details one tab away. Or the docs keep a rule that no longer fits.
- **Root question:** Which mode does a reader see first when an entry opens without a kept tab?
- **Options:**
  - **A.** Browse. A route that names an instance opens Inspect, and an honoured comparison intent opens Changes. Effort: Small.
  - **B.** Inspect, as today. The panel opens on the Selection hint, and the entry's details wait one tab away. Effort: Small.
  - **C.** The last mode that the reader chose, stored for each origin as the catalogue's width is. Browse at first. A shared address then opens differently for each reader. Effort: Small.
  - **D.** Browse for screens, and Inspect for components, whose Props and nested components are the point of their page. The reader learns one rule for each kind. Effort: Small.
  - **E.** A, plus an optional viewer prop that sets the first mode of an embedded viewer, such as Mokly Cloud's. It needs a public prop, its docs and tests, and a change to the design call that keeps the mode out of public inputs. Effort: Medium.
  - **F.** A, plus an address query beside `viewport` that names Inspect. A copied address then opens in the mode where the reader copied it. A mode change replaces the query of the current history entry, as a viewport change does. It changes the same design call for the address. Effort: Medium.
  - **G.** Every navigation to another entry opens Browse, also inside the shell. A route that names an instance and an honoured comparison intent keep their tabs. A reader who inspects several entries in a row must select Inspect again on each one. It drops the rule of `docs/protocol/mokly-viewer-shell-state.md:41-55`, the bullet **Panel**, that the tab survives in-shell navigation. Effort: Small.
- **Left out:** None. The options check brought back the host prop as E and the address query as F. Their reasons described today's code and timing, not the goal.
- **Wider fix:** None. The item sets one default.
- **Previous examples:** An honoured comparison intent selects Changes, in `docs/protocol/mokly-component-inspector-design.md:27-34`.
- **Related:** Decision 13: under its A, the first mode is a tab. Decision 21: under its C, the first mode decides how often a host highlight hides. The shell-state call of the design section "Browse and Inspect" keeps its address and prop parts open until this answer.
- **Recommendation:** A. A reader first sees what the entry is and uses the page, and a Used by link still opens Inspect. E and F can be added to A later.
- **Action:** ask the user, because A changes the requirement that a full page load selects Inspect.

### 19. Scrolling in Inspect rests on a guess

Chosen: **A**, on 2026-12-03, by Cal. Today's scroll rules hold in every
mode. In Inspect, a click selects and makes its frame active, so the wheel
over that frame scrolls the page. Elsewhere the wheel pans the canvas.

- Reason: a reader must reach content below the fold to click it, and A keeps
  the one active-frame rule that Cal chose on 2026-12-01.
- Rejected: the other options of the record below. So "browse would enable
  scrolling" in Cal's answer to decision 8 describes Browse only, as the
  design read it.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design. The brainstorm made it a design call on 2026-12-02, and the options check found a real choice in it. The options check of 2026-12-02 ran on it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-shell-canvas-stage.md:126-135` and `docs/protocol/mokly-shell-canvas-active-frame.md:10-68`, `docs/protocol/mokly-frame-canvas-input.md:43-49` and `:91-111`, `packages/viewer/src/shell/canvas_active_frame.ts`, and the design section "Browse and Inspect" of this plan.
- **Terms:**
  - **Active frame:** the one canvas frame whose page the wheel scrolls. A press in a frame makes it active. Pull request #642 added it.
- **Background:**
  - Only the active frame scrolls its page with the wheel. An inactive frame sends each plain wheel to the canvas, which pans.
  - A press in a frame makes it active and still reaches the page. In Inspect, a selection also makes its frame active.
  - Over an inactive frame, a touch swipe still scrolls the page. Every frame of the compact layout is active.
  - On 2026-12-01, Cal chose one active-frame rule for both tabs, because Changes selects nothing and its frames must still scroll.
  - Cal's answer to decision 8 says "browse would enable scrolling, clicking on links". The design reads this as a statement about Browse only, and keeps the scroll rules in Inspect.
- **Problem:** The wheel in Inspect rests on a reading of Cal's words that he has not confirmed. Under the other reading, the wheel in Inspect pans the canvas, as in a design tool, and no page scrolls.
- **Impact if no action:** The mockups, the docs, and the shell can build the wrong wheel behaviour for Inspect. The reading also decides how a reader reaches content below a frame's fold.
- **Root question:** In Inspect, does the wheel scroll a frame's page or move the canvas, and how does a reader reach content below the fold?
- **Options:**
  - **A.** Keep today's rules in every mode, as the design says. In Inspect, a click selects and makes its frame active, so the wheel over that frame scrolls the page. The cost: Inspect pans or scrolls depending on where the pointer is, unlike a design tool. Effort: Small.
  - **B.** Inspect has no active frame on the wide layout. Every frame sends the wheel to the canvas, which pans. A touch swipe still scrolls a page. A mouse reader reaches lower content through a Layers row or through Browse. The cost: this changes Cal's active-frame decision for Inspect. Effort: Medium.
  - **C.** No page scrolls in Inspect on any layout. The frame also stops touch scrolling and the scroll keys. A phone reader reaches lower content only through the Layers sheet or Browse. The cost: a frame change, more probe bytes, and new compact layout rules. Effort: Large.
- **Left out:**
  - Frames that grow to the full page height in Inspect, because the page then lays out at another viewport height. Inspect would then show another layout than Browse.
  - A modifier key that scrolls the page, because decision 2 rejected hidden gestures, and a touch screen has no keys.
- **Wider fix:** None. The item sets one rule.
- **Previous examples:** Pull request #642, commit `30f5f86d7`, with Cal's decisions 2C and 3B of 2026-12-01.
- **Related:** Decision 13 sets the switch between the modes. Decision 14: under B and C, the Layers rows become the main way to content below the fold. Decision 20: under C, the frame's Inspect state must also stop scrolling.
- **Recommendation:** A. A reader must reach content below the fold to click it, and A keeps the one scroll rule that Cal chose. B is the option if Cal meant that Inspect pans like a design tool.
- **Action:** ask the user, because "browse would enable scrolling" can mean that Inspect does not scroll, which B or C builds. No answer says which reading Cal meant.

### 20. The frame has no Inspect state

Chosen: **A**, on 2026-12-03, by Cal. A new optional `MountedFrame` method,
such as `inspect(on)`, with one wire message, turns the frame's Inspect state
on and off. While the state is on, the frame stops the default action of each
unmodified primary press and click, and it still reports the click. A mount
without the method keeps today's rule.

- Reason: it keeps custom adapters and older pages working, and it keeps the
  Inspect state apart from highlights and picks, which replace the frame
  mode.
- Rejected: the other options of the record below.
- Under Cal's answer A of the same day to review finding 102, the wire
  message goes into wire version 6 with the element messages, before the
  merge into `main`. Milestone 20 builds it.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design. The brainstorm made it a design call on 2026-12-02, and the options check found a real choice in it. The options check of 2026-12-02 ran on it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-frame-adapter.md:80-92` and `:144-145`, `packages/frame/src/frame_adapter.ts:110-131`, the click handler of `packages/frame/src/probe/runtime.ts`, the design section "Browse and Inspect" of this plan, and Milestone 20.
- **Terms:**
  - **Frame mode:** the mode that `highlight(keys, mode)` gives a frame: `off`, `highlight`, or `pick`. In `highlight` and `pick`, a click on a listed component runs no default action.
  - **Custom adapter:** a frame adapter that a host writes itself. It can leave out each optional `MountedFrame` method.
- **Background:**
  - Under decision 8, a click in Inspect never follows a link.
  - Some links and controls act inside the frame before the viewer hears the click. Examples are an external link, a hash link, and the page's own controls. Only the frame can stop them.
  - The brainstorm's design adds an optional `MountedFrame` method, in the pattern of `canvasScroll(forward)`, and one new wire message.
  - Decision 8's design call said no input kind goes on the wire. It did not choose how a frame learns that Inspect is on.
- **Problem:** No contract gives a frame a state in which it stops the page's default actions. The design's choice adds a public method and a wire message that no requirement covers.
- **Impact if no action:** Milestone 20 cannot build the frame's part of Inspect, and links that the frame handles itself still act in Inspect.
- **Root question:** How does a frame learn that a click in it must select something and must not act on the page?
- **Options:**
  - **A.** A new optional method, such as `inspect(on)`, with one wire message. While the state is on, the frame stops the default action of each unmodified primary press and click, and still reports the click. A mount without the method keeps today's rule. The cost: a public method, a message, and more probe bytes. Effort: Medium.
  - **B.** A fourth frame mode, such as `inspect`. Hover and click report any component, as in `off`, and no click runs its default action, as in `pick`. No new method or message is needed. The cost: a custom adapter can get a mode that it does not know. Each highlight or pick also replaces the mode, so the viewer must set it again. Effort: Medium.
  - **C.** In Inspect, a shell layer over the frames takes every pointer event. It asks the frame which component and element sit at a point, so no page action can run. The cost: a new point request on the wire, a round trip for each hover, and separate paths for focus and the wheel. Effort: Large.
- **Left out:**
  - The viewer ignores only the frame's request to follow a marked link, because external, unmarked, and hash links, and the page's controls, still act. That fails decision 8.
  - A lasting element pick while Inspect is selected, because a host pick would end it. A pick's Escape also sends no `escape` key, so Escape could not step up.
- **Wider fix:** A. One optional method for each frame state keeps custom adapters and pages built by earlier Mokly versions working, as `canvasScroll` and the element methods do.
- **Previous examples:** `MountedFrame.canvasScroll(forward)` from pull request #642. The element pick also stops a click's default action (`docs/protocol/mokly-frame-elements.md`, section "Element Pick").
- **Related:** Decision 19: under its C, the same state must also stop scrolling. Decision 21: its B adds one more frame mode. The open note on presses, in the design section "Browse and Inspect", waits for this answer.
- **Recommendation:** A. It keeps custom adapters and older pages working, and it keeps the Inspect state separate from highlights and picks, which replace the frame mode.
- **Action:** ask the user, because each option adds behaviour at the public frame adapter or the probe wire. No requirement covers a frame state that stops a page's actions.

### 21. A highlight stops links in Browse

Chosen: **A**, on 2026-12-03, by Cal. In Browse, every highlight only draws,
as an element highlight does. The frames stay in mode `off`, so links follow,
and hover and click report any component. Inspect and Changes keep today's
rules.

- Reason: it keeps decision 8's rule for Browse with no frame change, and it
  gives instance highlights the rule that element highlights already have.
- Rejected: the other options of the record below.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design. The brainstorm made it a design call on 2026-12-02, and the options check found a real choice in it. The options check of 2026-12-02 ran on it.
- **Category:** Docs or spec.
- **Location:** `packages/viewer/src/shell/workspace_inspection_runtime.ts:162-166` (`presentWorkspaceInspection`, which puts each frame in mode `pick`), `packages/viewer/src/shell/frame_inspection_controller.ts:166` (the `highlight` call of the instance highlight), the hit read and the click handler of `packages/frame/src/probe/runtime.ts`, [`docs/protocol/mokly-viewer-selection.md:108-112` at commit `94d54e9`](https://github.com/mokly-ai/mokly/blob/94d54e94d550863d02b9ddd43c5a1571d0bfd960/docs/protocol/mokly-viewer-selection.md?plain=1#L108-L112) (the hover and click rule that this decision changed), `docs/protocol/mokly-viewer-element-host-features.md:139-140` (the element highlight rule, in [Markers, Highlights, And Scroll](../docs/protocol/mokly-viewer-element-host-features.md#markers-highlights-and-scroll)), and the design section "Browse and Inspect" of this plan.
- **Terms:**
  - **Frame mode:** the mode that `highlight(keys, mode)` gives a frame: `off`, `highlight`, or `pick`. In `highlight` and `pick`, a click on a listed component runs no default action.
- **Background:**
  - Highlight components puts each frame in mode `pick`. A host's `highlightInstances` puts each frame in mode `highlight`.
  - In both modes, a click inside a highlighted component runs no default action, so its link does not follow. Hover and click report only the highlighted components.
  - An element highlight only draws. It does not change what hover and click report.
  - The brainstorm's design lets links follow under Highlight components in Browse. It also keeps the host highlight rules unchanged in every mode.
- **Problem:** In Browse, a link inside a highlighted component follows under Highlight components but not under a host highlight. No rule says what hover and click report to a host during a highlight in Browse.
- **Impact if no action:** A reader meets links that stop working while a host highlights a component, for example for a comment. Or the build changes the host event rule without a decision.
- **Root question:** In Browse, how does a highlight show components and still keep the page's links working, and what do hover and click report to the host meanwhile?
- **Options:**
  - **A.** In Browse, every highlight only draws, as an element highlight does. The frames stay in mode `off`, so links follow, and hover and click report any component. Inspect and Changes keep today's rules. The cost: this changes the selection contract's highlight rule for Browse. Effort: Small.
  - **B.** A new frame mode limits hover and click to the highlighted components and keeps every default action. Browse uses this mode for both kinds of highlight. It keeps the host event rule and decision 8. The cost: a frame change, a new wire value, and more probe bytes. Effort: Medium.
  - **C.** A host highlight shows only in Inspect and Changes, and Highlight components only draws in Browse. The cost: a host's highlight does not show while the reader browses, and under decision 18's A, Browse is the first mode. Effort: Small.
- **Left out:**
  - The calls as written, where a host highlight keeps its mode in Browse, because links inside it then stop following, against decision 8.
  - Every highlight keeps its mode in Browse, because links inside Highlight components then also stop following, against decision 8.
- **Wider fix:** A. One rule for every highlight in Browse, the rule that element highlights already follow, also covers a future kind of highlight.
- **Previous examples:** The element highlight rule at `docs/protocol/mokly-viewer-element-host-features.md:139-140`, in [Markers, Highlights, And Scroll](../docs/protocol/mokly-viewer-element-host-features.md#markers-highlights-and-scroll). Decision 8's record: "A host pick and Highlight components already cancel links before navigation."
- **Related:** Decision 20 adds the frame's Inspect state, and B adds another frame mode. Decision 18 sets the first mode, which decides how often C hides a host highlight.
- **Recommendation:** A. It keeps decision 8's rule for Browse with no frame change, and it gives instance highlights the rule that element highlights already have.
- **Action:** ask the user, because A changes the contract rule that a highlight limits hover and click to its components. B adds a frame mode at the public adapter, and C hides a host highlight.

### 22. The page mode has no name yet

Chosen: **A**, on 2026-12-03, by Cal. The first tab is labelled Browse. New
docs say "the Browse tab", so that they do not mean the whole shell.

- Reason: it is Cal's first word, and the collision is only in the docs, not
  beside the other tabs.
- Rejected: the other options of the record below. E, which stops calling the
  whole shell "Browse" in the docs, was not chosen, so the docs keep that
  name for the shell.
- The record of the question follows.

- **Severity:** Low. **Effort:** Small.
- **Source:** Design. The brainstorm of option I of decision 8 raised it on 2026-12-02. The options check of 2026-12-02 ran on it.
- **Category:** UX wording.
- **Location:** `docs/protocol/README.md:162`, `docs/guides/catalogue/browse.md:2`, `packages/ui/src/empty-state/empty-state.tsx:223`, and `packages/ui/src/panel-tabs/panel-tabs.tsx:15`.
- **Background:**
  - Cal called the mode "view/browse". Its label shows in the tab strip and in the phone's dock, beside Inspect and Changes.
  - The protocol docs use "Browse" 102 times in 56 pages, mostly as the name of the whole shell, such as "the Browse shell". Four shipped guides use it too, and the guide titled "Browse" covers the whole shell.
  - "View" names each rendered document, such as "Changed views" and "No mobile view", and the `view` field of the public selection.
  - "Preview" names the frames' documents in copy such as "Waiting for the component preview."
  - All options assume one word, as the other tabs have, because the tab strip and the dock's 44px controls must fit a 390px screen.
  - Options A to D keep "Browse" as the docs' name of the whole shell. E drops that assumption.
- **Problem:** The tab and the dock need a label, and each candidate already means something in Mokly.
- **Impact if no action:** A name that collides with an existing term confuses the readers of the guides and the agents that read the docs.
- **Root question:** What label beside Inspect and Changes tells a reader that the canvas acts as the page, without a word that already means something else in Mokly?
- **Options:**
  - **A.** Browse. It is Cal's first word, and a verb beside Inspect. New docs must say "the Browse tab", so that they do not mean the shell. The guide titled "Browse" can keep its title or get a new one. Effort: Small.
  - **B.** View. It is Cal's other word. It collides with "view" for a rendered document in the same panel. Effort: Small.
  - **C.** Preview. Design tools such as Webflow and Framer use it for this mode. It collides with the frames' previews. Effort: Small.
  - **D.** Interact. It has no meaning in Mokly yet, and it says what the reader does. It is longer, and rare as a tab label. Effort: Small.
  - **E.** A, and the docs stop calling the whole shell "Browse", a name that no requirement gives it. They call it "the shell" or "the viewer", and the guide titled "Browse" gets a new title. The tab then owns the word. The cost: about 102 uses in 56 pages, plus 4 guides through the `external docs implementor`. Effort: Medium.
- **Left out:**
  - Play, because it suggests a prototype player.
  - Navigate, because it covers links only, not scrolling or the page's controls.
- **Wider fix:** None. The item chooses one label.
- **Previous examples:** None found.
- **Related:** Decision 13 places the label.
- **Recommendation:** A. It is Cal's first word, and the collision is only in the docs, not beside the other tabs. E removes the collision for about a day of docs work.
- **Action:** ask the user, because each option is a correct name that needs new copy, and no copy rule chooses between them.

## Process from 2026-12-05

Cal chose option C of item 143 on 2026-12-05, for the rest of this plan:

- The W-440 orchestrator settles each edge case inside a recorded decision or
  answer as a design call, records it in the plan with its date and reason,
  and names it in one line to Cal, who can reverse it. Cal answers only these
  questions: a new gate, rejection, or stricter validation; a change of a
  stored format or a frame message; a reversal of one of his decisions; and a
  new rule for hosts.
- A review finding that is not a defect of the milestone's own changes goes
  into a follow-up item for after the merge, and the item does not ask Cal
  before a branch takes it.
- A docs or mockup milestone runs one review round. A code milestone keeps
  two.

On 2026-12-09 the orchestrator of Milestone 19 decided that each check of a
new follow-up item or of a design call gets this section in its prompt, as
the review prompts of the milestone do. Reason: the fresh check of the new
items of Milestone 19 applied the general rule on protocol changes without
this process, and so sent a question of the orchestrator to Cal (finding 203
of review round 1 of pull request #797).

Cal chose on 2026-12-07, after the Codex rate limit stopped several tasks: each
task of an action that runs on Codex starts on Codex. When its session stops
on the rate limit, the same task runs on Claude Opus 5.5 at max effort in a new
session, and that task does not try Codex again. Each workspace names each
such switch in its final report.

On 2026-12-08 Cal stopped the use of Codex, in his words "we are no longer
using codex", and updated the `models` skill. Every action runs on Claude, as
that skill gives, and the rule of 2026-12-07 no longer applies. No workspace
of this plan starts a Codex session.

## Design

### Terms

- **Element map:** one JSON file for one view. It lists the elements of the
  page body and their details.
- **Element number:** the position of an element in the map, counted from 0.
- **Owner region:** the innermost instance, slot, or root region that holds
  an element, as the
  [comparison contract](../docs/protocol/mokly-comparison.md#tree-model)
  defines ownership. Content outside every region belongs to the screen.
- **Element reference:** what a host keeps of a chosen element: the view, its
  document key, and the element number.

### The element map

- The core writes one map for each view of a screen or a component that has
  usage records. A use case step reuses the map of its screen view, because
  it shows the same document.
- The map holds a format version, the element count, and one row for each
  element. A row gives the tag name and namespace, the parent's element
  number, the owner region's index, the authored `id` and `class` values,
  and the source location. Strings repeat across rows, so the map keeps them
  in tables and the rows hold indexes. Design call (2026-11-30): rows with
  string tables, because the example's maps then cost about 1.5 KB with gzip
  for each view.
- The source location is the repository-relative path, the line, and the
  column of the element's start tag, for an element that an HTML screen or
  component template authored. The core already keeps it on each such
  element (`crates/mokly-html/src/html_arena.rs:109-123`). An element that the
  parser implies, a saved slot, a React render, and a story have no location.
  The details then show the owning instance's invocation source, which the
  usage records already carry. Design call (2026-11-30): no per-element
  location for React, because the sidecar returns HTML with no element
  positions, as decision 1 already said.
- The map gives no CSS rules, no text, and no attribute other than `id` and
  `class`. Design call (2026-11-30): the details panel needs only these, and
  each extra attribute grows every map. Decision 3 adds a digest of each
  element's own text, which holds no text, and a region table.

### Element numbers

- The numbers count every element in the tree under `body`, in tree order,
  without `body` itself. HTML, SVG, and MathML elements count.
- No HTML `template` element counts, and its content does not. A browser
  keeps template content outside the tree, and it removes a template that it
  attaches as a shadow root. Review item 48 of the core maps branch changed
  this rule on 2026-12-02; before, a template counted.
- An HTML `noscript` element counts, but its content does not. A
  scripting-enabled frame parses that content as text, and a script-free
  frame parses it as elements, so the numbers must not depend on it.
- The numbers do not depend on the head, so the probe's script and map in
  the head of a static page change nothing.
- Design call (2026-11-30): body-only numbers, because the head holds no
  content that a reader selects, and the static build adds to the head.

### The parse check

- A browser parses the serialized page, so its tree can differ from a tree
  that the core composed. Examples are a table row outside a table, a `div`
  inside a `p`, and misnested formatting tags.
- Decision 1 expected a new build check for this. The core already
  serializes each composed document and parses it again before it writes it
  (`crates/mokly-html/src/normalization.rs:88-155`), with scripting off. It
  keeps the source locations and the regions on the parsed tree
  (`crates/mokly-html/src/normalization_annotate.rs:88`). The map numbers
  that normalized tree, so its numbers are the parser's numbers.
- Design call (2026-11-30): no second parse at build time, because the
  normalized tree is already the parse of the page. The numbering rules skip
  the parts where a scripting-enabled browser differs: `template` content,
  which the core keeps as children (`crates/mokly-html/src/html_sink.rs:67-69`),
  and `noscript` content.
- The runtime check below covers part of what the build cannot see. A
  consumer script can change the page in a frame that runs scripts. A browser
  can parse some bytes differently. Under Cal's answer A of 2026-12-03 to
  review finding 95, element requests and element events use a number only
  while the document has the count and the tag checksum of a passed check. A
  change that keeps both values is outside what the check can see.
- A view with more than 1,000,000 elements gets no map. Design call
  (2026-11-30): the wire bounds each number, as it bounds coordinates.
- Design call (2026-11-30): no build warning for a view without a map,
  because a new warning fails `build --strict`, and a new gate needs the
  user's consent. A later decision can add the warning.

### Delivery

- The map of a view lives at `mokly-viewer/elements/<documentKey>.json`. The
  index already carries the document key of each view, so the viewer derives
  the address and needs no new field in the index or the details.
- Serve answers the route for each document key of the current index, and
  renders the view on request as it does for documents. It answers an
  unknown key with 404. The static build writes the map of each current view
  that has one, and `publish` uploads it with the other files.
- A control preview of Serve keeps the map of its temporary document as a
  file of its preview bundle, so element inspection works on edited props
  too. The viewer reads that file under the load rule of the next item.
  The design call on review item 80 of the core maps branch set this on
  2026-12-02.
- The viewer loads a frame's map, and runs the runtime check, when the frame
  first shows in Inspect, before the first element click. In another tab, it
  loads the map on the frame's first element interaction: an element pick,
  an element marker, an element highlight, or a scroll to an element. It
  keeps the map per document key. It reads the map through the host
  transport of decision 6 when the host gives one, and otherwise under the
  fetch rules of comparison documents.
  - Note of 2026-12-04: under Cal's answers of that day, the viewer also
    reads the map and runs the check of each frame that shows while a host
    listens to hover or click (item 139), and it checks again after each
    `geometry` event in Inspect (item 130) and during an element pick (item
    140). A control preview's map lives at a path under its render id, so the
    rules use the frame's map, not always the map of a document key (item
    137). The section "Maps" of
    `docs/protocol/mokly-viewer-element-selection.md` states the rules, and
    the section "Reads" of `docs/protocol/mokly-element-map.md` states the
    frame's map and the read moment of item 139. Milestone 25 wrote them.
- On 2026-12-03 Cal chose option A of review finding 95: a frame names an
  element only after a runtime check passes. The first show in Inspect then
  replaced the first element interaction of Inspect, so that the first click
  outside every component still selects its element. That also replaced
  the design call of 2026-12-01 that a component selection loads the map
  for the keyboard path, which decision 15's C removes.
- On 2026-12-04 Cal chose option A of
  [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md). The read and the check
  take time, so a first click can come before the check passes. Component
  clicks work at once. The Layers head and the Selection section show that
  element details are loading until the check passes. A click outside every
  component selects its element only after the check passes. Milestones 26
  and 27 draw and state this pending state. Milestone 21 built its state in
  the Layers model, and Milestones 18 and 19 build the rest. Design calls of
  2026-12-04 in the section "Browse and Inspect",
  part "The Layers tree", settle its details. They give the line
  `Loading element details…`, its places, its end, and the rows meanwhile.
  The orchestrator of this plan accepted the end that they give on
  2026-12-04. Finding 9 of review round 2 of the Milestone 27 branch widened
  that end on the same day to one rule: the line ends when the read of the
  map and any runtime check after it settle, whatever the result. The
  section "Head" of `docs/protocol/mokly-viewer-layers.md` states the line's
  start, its end, and its restart.
- Design call (2026-11-30): one file per document key, not a field of the
  entry detail. A detail loads on each navigation, and the maps are needed
  only for element work. The detail format and the cloud readers then stay as
  they are.
- Design call (2026-11-30): the map holds no document key. Light and dark
  views usually have the same body, so their maps are equal bytes, and the
  cloud stores them once.

### Frames

- Both built-in adapters run the shared event runtime, so element support
  goes into that runtime once.
- The runtime finds the element under the pointer, numbers it under the
  numbering rules, measures its boxes and its box model, and scrolls it into
  view. Box rules and clipping follow the instance rules. It reports the
  element under the pointer with each hover and click. Under Cal's answer A
  of 2026-12-03 to review finding 95, it reports the element only when the
  page at the event still matches the last runtime check that passed.
  Milestone 22 builds that rule.
- Since pull request #634, hover and click reuse the last instance
  measurement until the next geometry event, `list`, or `highlight`, because
  one measurement of a large page can take longer than a frame. Design call
  (2026-12-01): the element under the pointer comes from the browser's own
  hit test, and the runtime measures an element only on request, so element
  hover keeps that rule.
- A click without a pointer position, such as Enter or Space on a focused
  control, takes its target, not the point at the frame's top-left corner.
  A right-button `auxclick` is not a click. Design call (2026-12-01): both
  fix defects that the instance hit test has today, and the element hit
  test would inherit them.
- The runtime also measures a list of elements, for element markers and
  highlights, and picks an element in a host pick. A pick blocks a click's
  default action on the picked element, as it does for an instance.
- Before the first element request, the host sends the map's element count
  and a checksum of its tag names in order. The runtime computes both for its
  document. When either differs, every element request fails with
  `invalid-boundary`, and component inspection goes on. Under Cal's answer A
  of 2026-12-03 to review finding 95, element requests and element events use
  a number only while the document has the count and the tag checksum of a
  passed check. A reorder of sibling elements with the same subtree tags keeps
  both values, so the check cannot see it. Design call (2026-11-30): a
  checksum beside the count, because a moved element keeps the count but
  shifts the numbers. The checksum is a short non-cryptographic hash, because
  the probe has no room for SHA-256 and the frame is not trusted anyway.
- Under Cal's answer C of 2026-12-04 to
  [the item `tag-checksum-work-bypasses-budget.md` at commit `43b972adb`](https://github.com/mokly-ai/mokly/blob/43b972adb579d612c5058ba98ecc127ab1d45d44/plans/follow-ups/tag-checksum-work-bypasses-budget.md), the checksum uses
  one fixed-width digest for each distinct tag. A reader then hashes each
  string of the map's table once, and a fixed number of bytes for each row. So
  the work of a check follows the file size and the row count. Milestone 25
  builds it in the writer, the Rust reader, and the frame check.
- The probe still sends only numbers, keys, and boxes. The viewer reads the
  tag, the classes, and the source from the map.
- The [frame probe milestone](#milestone-6-frame-probe-element-messages)
  supersedes the design call of 2026-11-30. That call put the element
  messages in version 5 and planned to reject version 4 sessions, as the
  decision of 2026-11-27 did for version 3. The adapter now runs version 6
  sessions with element inspection and keeps version 5 and 4 sessions for
  catalogues that serve those probes. The Cloud section gives the probe
  that Mokly Cloud serves.
- Before 1.0.0, a format takes at most one new number between two releases.
  When the live presence plan lands first in the same release window, this
  change adds its messages to that version 5, and the reverse. Cal's answer
  A of 2026-12-03 to review finding 102 replaced this for the frame wire: a
  change of the frame messages that `main` ships after the window's new
  number waits for the next release window, or merges together with the
  change that takes the number, as `docs/protocol/mokly-format-versions.md`
  says.

### Viewer

- The canvas selection holds a frame, an instance, or an element. Under
  decision 2, a click on the selected component, or inside the component of
  the selected element, selects the element under the pointer. A click
  outside every component selects its element at once. Under Cal's answer A
  of 2026-12-04 in the section "Delivery", such a click selects its element
  only after the frame's runtime check passes. Escape goes up one
  step, and hover outlines what the next click selects. Decision 7 sets which
  component decides when components nest or hold slot content. Under
  decision 8's option I, these clicks apply in Inspect only. No click in
  Inspect follows a link, as the section "Browse and Inspect" says.
  - Note of 2026-12-04: under Cal's answer A of that day to item 141,
    [the item `second-click-on-instance-text-leaves-it.md` at commit `e5871be8f`](https://github.com/mokly-ai/mokly/blob/e5871be8f82bb978f00fedb31f1a1929975f3a93/plans/follow-ups/second-click-on-instance-text-leaves-it.md), a later
    click selects the element under the pointer only when the component that
    decides the click holds that element. Otherwise the selection stays. The
    section "Clicks" of `docs/protocol/mokly-viewer-element-selection.md`
    states the rule.
- A frame without element details keeps today's component clicks in
  Inspect: a click selects a component, and a click outside every component
  selects nothing. Its links follow the rules of the section "Browse and
  Inspect" and of decision 20. Design call (2026-12-01): the scope of element
  clicks exists only where the viewer can name elements.
- While Highlight components is on, a click selects components only, as
  today, and element clicks resume when it is off. Design call (2026-12-01):
  the switch is a component view, and its frame reports only the outlined
  components.
- Escape goes from an element to its parent element. From the top element
  of the owner it goes to the owner. Under decision 17's C, Escape from a
  component inside another component selects the component that holds it,
  and Escape from an outermost component clears the selection, as today.
  Design call (2026-12-01): Escape follows the path that the Selection
  section draws, and the owner chip stays the quick way to the component.
  Under decision 15's C, the Layers tree shows that path in place of the
  Selection section's buttons. Under decision 16's B, the owner of slot
  content is its holding component.
- The element selection draws the instance selection visuals: the outline,
  the handles, a name tag, a size tag, and the padding redline. The name tag
  shows the tag name and the first class.
- Inspect's Selection section shows the selected element: its tag, `id`, and
  classes, its source location, and its size and box model. A chip names the
  owning component and selects it. Under decision 16's B, the chip names the
  holding component, also for slot content. Under decision 15's C, the
  element's path from its component and its children are not buttons. The
  Selection section shows no path and no children, because the Layers tree
  shows them. A design call of 2026-12-03 in the section "Browse and Inspect"
  sets this rule.
- An element selection clears when its frame is replaced, when its map is not
  available, or when the runtime check fails, as an instance selection clears.
- The compact layout's pill names the selected element, the word "in", its
  owner, and its left padding, such as `a.firna-view in Action padding 10`.
  Under decision 16's B, the owner of slot content is its holding component.
- Under decision 15's C of 2026-12-03, a component's Selection section has
  no Elements row. The row went with the keyboard path. It named the
  component's top element as a button, and a child that was the top element
  of a nested component showed and selected that component.
- The owner chip of an element outside every component names the screen,
  and its source is the screen's file without a line. The source of an
  element that a React render made names its owner first, such as
  `Action at src/components/toolbar/toolbar.mokly.tsx:27`.
- The hover outline of the element that the next click selects is a 1px
  outline with a soft tag. A phone draws no hover.
- While nothing is selected, the Selection section reads "Click an element
  on a frame to inspect it." Design call (2026-12-01): one hint that is
  true for every click, because an element has no props. While element
  details load, the line `Loading element details…` stands directly below
  the section's head, above the hint, under a design call of 2026-12-04 in
  "Browse and Inspect".
- Design calls of 2026-12-01 from the mockups: the element states live on
  the Canvas page `design/canvas/elements`, beside Inspect, because the
  Inspect page already holds five screens. Invoice becomes an HTML screen
  in the depicted catalogue, so a state can show an element's own template
  line. The mockups extend the design copies of the selection parts,
  because the `@mokly/ui` parts cannot draw an element before Milestone 8.
- Under decision 15's C of 2026-12-03, the Layers tree of the section "Browse
  and Inspect" is the keyboard way to an element, and Inspect's Selection
  section gives no keyboard path. The answer replaced the design call of
  2026-11-30, which gave the Selection section a keyboard path beside the
  clicks of decision 2: the path from the owning component and the selected
  element's children as buttons. That call had two reasons: the options
  check found no keyboard way to an element, and the Components section
  already gave one for instances.

### Browse and Inspect

Option I of decision 8 splits the canvas into a Browse mode and an Inspect
mode. This section holds its design. Cal answered decisions 13 to 22 on
2026-12-03, and each part below follows the chosen option. The options check
of 2026-12-02 confirmed each design call of 2026-12-02 below. Three other
calls of the brainstorm became decisions 19, 20, and 21. Milestone 16 settled
the five questions that the answers left open with design calls on
2026-12-03.

#### Modes

- The canvas has two modes, Browse and Inspect. Changes stays a third state,
  in which the canvas compares.
- Under decision 13's A, the right panel's tabs are the switch: Browse,
  Inspect, and Changes, in that order. Decision 22's A names the first tab
  Browse. Under decision 18's A, a full page load opens Browse.
- Design call (2026-12-02): the mode is shell state, as the panel tab is
  today. No field of the public selection, no address query, no prop, and no
  event names it. Reason: the selection contract keeps the panel tab out of
  the public selection, and a host pick already takes the click in every tab.
  Decision 18's A keeps this call, because Cal did not choose its options E
  and F, which add a prop or an address query.
- Design call (2026-12-02): a route that names an instance, such as a Used by
  link, selects Inspect. Reason: the explorer contract says that Inspect then
  shows the instance in Selection, as an honoured comparison intent selects
  Changes.
- Design call (2026-12-02): a component or element selection made in Inspect
  stays while Browse or Changes shows, and only Inspect draws it. A route
  change clears it, as today. Reason: Changes keeps the selection in this way
  today.

#### The canvas in each mode

| Input                                | Browse                                                            | Inspect                                                                      | Changes          |
| ------------------------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- | ---------------- |
| A click or a tap in a frame          | Acts on the page. A link follows. Nothing is selected.            | Selects under decisions 2 and 7. An unmodified click runs no default action. | As today.        |
| Enter or Space on a focused control  | Acts on the page.                                                 | Selects, as a click does.                                                    | As today.        |
| A modified or middle click on a link | Opens the destination in a new tab, whatever its target.          | Opens the destination in a new tab, whatever its target.                     | As today.        |
| Hover                                | No outline.                                                       | A 1px outline shows what the next click selects.                             | No outline.      |
| Wheel, swipe, pinch, pan, zoom, Fit  | As today: the active frame scrolls, and elsewhere the wheel pans. | As today, under decision 19's A, once the page takes input (item 129's B).   | As today.        |
| A frame's label on a variant set     | Selects the frame.                                                | Selects the frame.                                                           | Selects nothing. |
| Escape                               | Ends a highlight or a pick, then clears a selected frame.         | Ends a highlight or a pick, then steps up under decisions 2 and 17.          | As today.        |
| A click on the empty canvas          | Clears a selected frame and ends the active frame.                | Clears the selection and ends the active frame, as today.                    | As today.        |

- Design call (2026-12-02): in Inspect, no unmodified primary activation runs
  its default action. A pointer click, Enter, or Space on a focused control
  selects under decisions 2 and 7. A link does not follow, and a checkbox or a
  disclosure in the page does not toggle. Reason: decision 8's design call says
  that the mode decides what a click does, with no input kind on the wire. A
  click without a pointer position already reports its target. Under decision
  20's A, the Inspect state stops these actions. A mount without it keeps them.
- Design call (2026-12-02): in every mode, a modified or a middle click on a
  marked link opens its destination in a new tab, whatever target the link
  names, also `_top` or `_parent`. It selects nothing. Reason: Cal's
  answer B of 2026-12-04 to
  [the item `modified-click-explicit-target.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/modified-click-explicit-target.md) requires it, the canvas
  stays as it is, and no selecting gesture uses a modifier.
- Decision 19's A keeps today's rules for the wheel, a swipe, and the active
  frame in every mode, as the table says.
- Design call (2026-12-02): Browse selects no component and no element. It
  draws no hover outline, no component or element selection, and no pill.
  Reason: hover shows what the next click selects, and a click in Browse acts
  on the page.
- Design call (2026-12-02): Browse keeps the selection of a frame. Variants
  and a frame's label select a frame of a variant set in both modes, and the
  selection makes that frame active. Reason: Props in Inspect edits the
  variant of the selected frame, and Variants moves to Browse.
- Design call (2026-12-02): Escape in Browse ends Highlight components or a
  host pick first. Then it clears a selected frame and ends the active frame.
  Reason: Inspect's Escape follows this order for a frame today.

#### The panels

- Design call (2026-12-02): Browse shows the entry. Reason: decision 8 lists
  the head, Variants, and Frames for Browse, and the rationale and the
  evidence follow the head today. Browse holds these parts:
  - The head, with its Details rows and its breadcrumbs.
  - The rationale.
  - The comparison evidence of an entry without Changes.
  - Variants.
  - Frames, with Highlight components.
- Design call (2026-12-02): Inspect shows the selection: Selection, Props,
  and Usage. Reason: decision 8 lists these parts for Inspect. Under
  decision 14's B, the Layers tree stands above them as the top part of
  Inspect. Under decision 15's C, the Components section goes.
- Under decision 13's A, an entry whose Inspect would hold nothing has no
  Inspect tab. It shows the Browse tab, with Changes where the entry has it.
  These entries are a page, a Markdown document, a use case, and a removed
  screen's previous version.
- In Inspect, the section head on the canvas and the compact entry bar still
  name the entry.

#### Highlight components

- Design call (2026-12-02): the switch stays in Browse's Frames section, and
  it keeps one state in every mode. Reason: decision 8 lists it for Browse.
- Under decision 21's A, every highlight in Browse only draws its masks and
  its labels, and the page keeps its clicks and its links. The frames stay in
  mode `off`, so hover and click report any component.
- Design call (2026-12-02): a highlight label is a shell control. In Browse
  it selects its component and selects Inspect. Reason: the explorer contract
  says that a selected region shows in Selection, which Inspect holds. Below
  60% zoom the labels hide, so a fitted canvas in Browse then offers no label
  to select.
- Design call (2026-12-03): a highlight label in an entry without an Inspect
  tab, such as a use case, only draws. Reason: such an entry has no Inspect
  to select into. The Example tour draws Highlight components, and its labels
  show at 78% zoom in `design/canvas/flows/tour/mobile`.
- Design call (2026-12-03): a highlight label takes the clicks over its own
  area, also where it covers a page link. Everywhere else, the clicks of
  Browse reach the page, under decision 21's A. Reason: the label is a shell
  control over the frame. On `design/canvas/browse/highlight`, the
  `Toolbar · toolbar` label covers half of the link "Open the details screen".
- Design call (2026-12-02): in Inspect, the highlight keeps today's rules. A
  click selects highlighted components only, and Escape ends the highlight.
  Reason: the element selection contract.
- Design call (2026-12-03): the selection takes over the nested focus of the
  highlight, which a selected or expanded nested entry of the Components
  section gives today (`docs/protocol/mokly-component-explorer.md:142-153`).
  Reason: the tree's keys give Right and Left to opening and closing, and
  Enter to selecting. A row that focused when it opened would select each row
  that a keyboard reader opens. In the built viewer, that focus already
  selects the instance, so the selection keeps that behaviour.
  - In Inspect, while Highlight components is on, selecting a nested
    component focuses the highlight on its instance. A Layers row or a
    highlight label can make that selection.
  - Design call (2026-12-03): at the nested depth of the explorer contract
    (`docs/protocol/mokly-component-explorer.md:155-161`), the highlight
    draws the selected nested component and its siblings with their labels,
    and the rest dims again. Reason: the contract gives this depth, so that a
    large shared container does not hide its nested controls. The built
    viewer never drew this depth, so Milestone 19 builds it.
    `design/canvas/layers/default/highlight-nested` draws it.
  - On 2026-12-04 Cal chose option C of
    [the item `nested-highlight-tags-overlap.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/nested-highlight-tags-overlap.md) for the places of the
    labels and the tags. The selection's name tag takes the place of the
    selected instance's label, so the two never cover each other. A label
    moves below its box when the box above it would hide the label. The rule
    holds for every label at every depth. It replaced the design call of
    2026-12-03 that kept each label 22px above its box and the selection's
    tags as today. Under that call, a tag could cover a label or a stacked
    neighbour. Milestone 26 draws the new places on
    `design/canvas/layers/default/highlight-nested`, Milestone 27 states them,
    and Milestone 19 builds them.
  - Design call (2026-12-04): in Inspect, on the frame that holds the
    selection, while Highlight components is on, the highlight draws no label
    for the selected instance. The selection's name tag stands in the label's
    place, above the top-left corner of the box, where the canvas selection
    draws it. It still names the instance's component. Every other frame
    keeps the instance's label, because a selection belongs to one frame. The
    Browse tab and Changes draw no component selection, so they keep the
    selected instance's label. The name tag does not move below its box.
    Reason: Cal's answer C gives the name tag the label's place. The canvas
    selection already draws its name tag there. So the selection keeps one
    place for its tags at every depth, with or without the highlight. The
    orchestrator of Milestone 26 made this call. Milestone 27 states it, and
    Milestone 19 builds it.
    - Design call (2026-12-04), which refines the call above: an instance
      with several copies has one label, at its first copy. The label gives
      way only when the reader selected that copy, wherever the label
      stands, above its box or moved below it. When the reader selects
      another copy, the label at the first copy stays, unless the name tag of
      a selection covers it under the call on any selection's name tag below.
      The docs implementor of Milestone 26 asked on 2026-12-04 whether the
      label gives way when the name tag stands above another copy. Its
      options were A, which removes the label whenever its instance is
      selected, B, which lets the overlap test of the call on any selection's
      name tag decide every label, and C, this refinement. Reason: C keeps
      Cal's "the selection's name tag takes the place of the selected
      instance's label" for the copy that the label marks, also where the
      label moved below. So the selected instance never shows its name twice,
      and no other copy loses its name. B would keep a label that moved below
      beside the name tag of the same selected instance. The orchestrator of
      Milestone 26 chose C. Milestone 27 states it, and Milestone 19 builds
      it.
      - Note of 2026-12-04: the pages correct "at its first copy". The label
        stands at the copy whose box places it: the first copy that shows a
        box, which can be a later copy. It gives way only when the reader
        selected that copy, also when it moved below its box. Finding 10 of
        review round 2 of the Milestone 27 branch set this correction,
        because a copy that shows no box places no label. The section
        "Frames Filter And Highlighting" of
        `docs/protocol/mokly-component-workspace-design.md` and the section
        "Selected Instance" of
        `docs/protocol/mokly-viewer-selection-presentation.md` state it.
  - Design call (2026-12-04): a label moves below its instance when its place
    above would overlap a box of another highlighted instance in the same
    frame. That place is 22px above the top edge of the instance's first box,
    at that box's left edge, as the viewer places a label today. It has the
    label's height and width. A label is 19px high, so its place ends 3px
    above the box. The moved label stands 3px below the smallest rectangle
    that holds all the boxes of its instance, at that rectangle's left edge.
    So it never covers its own instance, and its gap mirrors the 3px between
    a label above and its box. Only the boxes of the other highlighted
    instances of the same frame count. The dimmed page, the frame's edges, and
    the selection's tags never move a label. A moved label stays below its
    instance also where a box below would hide it. Reason: Cal's rule names
    one move, and with boxes above and below, either place covers a
    neighbour. The test and the gap make the rule exact enough to draw and to
    state. The orchestrator of Milestone 26 made this call. Milestone 27
    states it, and Milestone 19 builds it.
    - The test uses the sizes that the canvas draws: the label at its own
      size, which stays the same at every zoom, against the other boxes at
      the canvas's zoom. So a label can stand above its box again at a high
      zoom, where the boxes then leave it room. The stacked Actions of the
      phone frame stand 6px apart, so their label moves below up to about
      367% zoom. The static mockups draw each frame at one zoom and scale a
      label with its frame, so they place it in page pixels. Reason: the
      rule exists to stop an overlap that the reader sees, and only the drawn
      sizes show it. The other reading, a label of 19 page pixels at every
      zoom, would let a drawn label cover a neighbour at a low zoom. The
      docs implementor of Milestone 26 asked this question on 2026-12-04,
      and the orchestrator of Milestone 26 made this call.
    - Note of 2026-12-04: for an instance with copies, the pages place a
      moved label 3px below the smallest rectangle that holds the boxes of
      the copy that the label marks, the copy whose box places it, not all
      the boxes of its instance. Its place above uses the boxes of that copy
      too. Reason: the label stays at the copy that it marks, also when it
      moved below its box, under the note on copies above. The section
      "Frames Filter And Highlighting" of
      `docs/protocol/mokly-component-workspace-design.md` states it.
  - Design call (2026-12-04): the selection's size tag keeps its place below
    the middle of the selected box at every depth. It keeps that place also
    where it covers a stacked neighbour. On the phone frame Mobile · Light of
    `design/canvas/layers/default/highlight-nested`, the Toolbar stacks its
    two Actions 6px apart. The size tag stands 8px below the selected first
    Action, so it covers the second Action. Reason: Cal's answer C moves the
    labels and gives the name tag the label's place, and no option of the
    item moved the size tag. The canvas selection draws the size tag there
    with or without the highlight. `design/canvas/layers/components` shows it
    over the second Action with the highlight off. The orchestrator of
    Milestone 26 made this call. Milestone 27 states it, and Milestone 19
    builds it.
  - Design call (2026-12-04): a label gives way to the name tag of any
    selection that would cover it. When the reader selects an element, such
    as the top element of a nested component, the element's name tag stands
    above the element's top-left corner. The label of its holding component
    can stand there, and that label then draws no chip, as the selected
    instance's label draws none under the call on the name tag above. The
    test: the name tag's place, with its height and width, overlaps the
    label at the label's own place, above its box or moved below it. The
    Selection section's chip still names the holding component. No artboard
    shows an element selected under the highlight, so the mockups draw
    nothing for it. Reason: it applies Cal's answer C to item 123 to the
    same overlap for an element, with one rule for every selection. Option C
    of the question, a label that moves below its box, would put the label
    on the size tag below a small box, such as an Action, and on a stacked
    neighbour on the phone. The orchestrator of Milestone 27 asked this
    question on 2026-12-04. Its options were no rule as A, this call as B,
    and a label that moves below its box as C, and it recommended B. The
    orchestrator of Milestone 26 made this call. Milestone 27 states it, and
    Milestone 19 builds it.
  - Design call (2026-12-04): the nested highlight has a second saved state,
    `design/canvas/layers/default/highlight-nested-closed`, "Nested Action
    with the sheet closed": the same selection with the phone's Inspect sheet
    closed. On a phone it shows the name tag, the size tag, the label
    `Action · secondary` below the second Action, and the selection pill
    above the dock. Its desktop artboard is the same as `highlight-nested`.
    Close panel of `highlight-nested`'s phone sheet opens it, and its pill
    and its dock open `highlight-nested` again. Reason: review finding 1 of
    the Milestone 26 branch showed that at 390 × 844 the open sheet covers
    the second Action and its moved label. A closed sheet is a state that the
    product reaches at every phone height. No rule pans the canvas above an
    open sheet, and [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md)
    asks Cal for one. The orchestrator of Milestone 26 made this call, and
    Milestone 27 lists the state.
    - Note of 2026-12-04: Cal's answer C of that day to
      [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md) gives the rule:
      on a phone, the canvas pans a selection above the open panel sheet,
      and a selection in an expanded sheet first lowers the sheet. Milestone
      30 redraws the phone artboards under it, and this closed state stays as
      the destination of Close panel. The section "Compact Layout" of
      `docs/protocol/mokly-shell-device-chrome.md` states the rule. Under the
      design calls of Milestone 30 in "Phone and compact layout", this closed
      state keeps the pan of `highlight-nested`.
  - Opening or closing a Layers row selects nothing, so it does not focus.
  - Browse shows no tree, so its highlight draws the outermost components. A
    label in Browse selects its component and selects Inspect.

#### The Layers tree

- Under decision 14's B, the tree is the top part of Inspect in the right
  panel, above the Selection section, in its own scroll region. It shows
  while Inspect is selected. The catalogue stays in view at the left. The
  tree takes the panel's full width, 312px, or 284px below 1180px. It
  shares the panel's height with the details below it. Browse and Changes do
  not show it.
- Design call (2026-12-02): the tree lists one frame's page: the frame that
  holds the selection, else the first shown frame. Reason: the Components
  section uses this rule today.
- Design call (2026-12-02): the tree reads three sources. Reason: the viewer
  reads element details from the map, and the usage records name each
  instance.
  - The element map of the frame's document key gives each element's tag,
    parent, owner region, `id`, and `class`.
    - Note of 2026-12-04: under Cal's answer E of that day to item 137,
      [the item `control-preview-map-has-no-address.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/control-preview-map-has-no-address.md), the tree
      reads the frame's map: the map of a saved view's document key, or the
      map at a control preview's path under its render id. The section
      "Rows" of `docs/protocol/mokly-viewer-layers.md` states it, and the
      section "Reads" of `docs/protocol/mokly-element-map.md` defines the
      frame's map. Milestone 25 wrote that definition.
  - The map's region table gives each component region and each slot region.
  - The frame's usage records give each component's title and instance id.
- Design call (2026-12-02): the tree has these rows, and no row shows text.
  Reason: the canvas selection holds a component or an element, so each needs
  a row. The map holds no text, and no text leaves the frame.
  - A component row stands above the top elements of each component region.
    It reads as the Components section reads today, such as
    `Action · primary`.
  - An element row names the element by its tag and its first class, such as
    `div.example-toolbar-actions`, as the selection's name tag does.
  - Under decision 16's B, a slot row stands above slot content. It names
    the slot and the region that wrote the content, such as
    `children · from Welcome`. Each row stands under the row of the
    innermost element, instance region, or slot region that holds it on the
    page, so slot content sits under its holding component, below its slot
    row. The usage gives the region around each region, and rows at one
    place keep region order. Finding 8 of review round 2 of the Milestone 27
    branch set this rule on 2026-12-04, in place of "The rows nest as the
    elements nest on the page". Reason: that sentence nests no row inside a
    region that holds no element, such as a component that renders nothing
    in a slot that holds no element.
- Design call (2026-12-02): with nothing selected, the tree opens the element
  rows down to the outermost components. It keeps the component rows closed.
  Reason: the Components section shows its top instances with nested lists
  closed, and Highlight components starts with the outermost components.
- Design call (2026-12-03): the default depth opens only the element rows that
  hold an outermost component, so the paths down to the outermost components
  stand open. Every other element row and every component row stay closed.
  Rows inside a component that the reader opens follow the same rule. Reason:
  the call of 2026-12-02 shows the outermost components, as the Components
  section shows its top instances. Read as every row outside a component, that
  call opens 23 rows in Welcome against 12, and far more in a large view.
- Design call (2026-12-02): a canvas selection opens each row on its path,
  marks its row, and scrolls the row into view in the tree's own scroll
  region. Every other row stays as the reader left it. Reason: Cal's "as you
  click down you see those elements expand", and the catalogue tree's rule
  for its active row.
  - Design call (2026-12-03): a selection also opens its own row, whatever
    its kind, so a selected element shows its children and a selected
    component its top elements. Reason: the Selection section shows no path
    and no children, so the tree shows them, and one rule serves every kind
    of row.
- Design call (2026-12-03): when the tree's frame changes, such as after a
  phone pick or a change of the Frames filter, the tree opens at its default
  depth. When a selection clears on the same frame, each row stays as the
  reader left it. Reason: the open rows belong to the frame that the reader
  opened them in.
- Design call (2026-12-02): a row press selects its component or element on
  the tree's frame. The frame becomes active, its page scrolls to the
  selection, and the details below the tree show it. Reason: a Components
  row does this today.
- Design call (2026-12-02): a row hover draws the canvas hover outline of its
  component or element. Reason: the outline shows what a selection would be,
  so the reader finds the layer on the canvas.
- Design call (2026-12-02): the tree is a tree widget. Up and Down move
  between rows, Right opens a row, Left closes it or moves to its parent, and
  Enter selects. The mockups draw it as a picture of itself, as they draw the
  panel tabs. Reason: a view has a median of 222 elements, so a tab stop on
  every row is too slow.
- The tree reads the map that the viewer loads when the tree's frame first
  shows in Inspect, as the section "Delivery" says. Decision 14's B puts the
  tree in Inspect, and Cal's answer A to review finding 95 moved the map load
  to that moment. Both answers of 2026-12-03 replaced the design call of
  2026-12-02 that opening the Layers tab reads the map.
- Design call (2026-12-02): a frame without element details shows its
  component rows only, nested from its usage, with the line "Element details
  aren’t available for this frame." Reason: the element selection contract
  gives this state, and a failed check means that the numbers can point at
  the wrong elements. The rule covers these frames:
  - A mount whose adapter has no element methods.
  - A frame whose read of the map fails, such as for a missing map, or
    whose map fails the check of decision 9. Finding 9 of review round 2 of
    the Milestone 27 branch widened this bullet on 2026-12-04 from a map
    that is missing or fails that check, because a read can also fail for a
    while, such as with HTTP 500, and a later read can then pass.
  - A frame whose runtime check failed.
- Design call (2026-12-03): the line "Element details aren’t available for this
  frame." shows in the tree's head, and still below the Selection head.
  Reason: the tree's call of 2026-12-02 gives the tree the line, and
  `docs/protocol/mokly-component-inspector-design.md` requires it below the
  Selection head. Only Milestone 17 may change that requirement.
- Decision 16's B settles the open note of 2026-12-02 on "nested from its
  usage". The component rows nest as the usage ranges nest on the page,
  which gives the holding component. The owner tree of today's Components
  section does not apply.
- Design call (2026-12-02): the tree draws the rows under open rows only.
  Milestone 19 measures it on the example and on the large fixture. Reason: a
  map can hold 1,000,000 rows, and the example's median view holds 222.
- Design call (2026-12-02): the mockups draw the tree as a design part under
  `examples/basic/specs/design/library` until Milestone 19 adds it to
  `@mokly/ui`. Reason: the element states made the same call on 2026-12-01.
  - Note of 2026-12-09: Milestone 19 added the tree to
    `@mokly/ui/layers-tree`, and the design part renders the package tree.
    The mockups' split of Inspect stays their own markup.
    `plans/follow-ups/mockups-inspect-split-own-markup.md` asks after the
    merge whether the mockups render the package's `InspectSplit`.
- Under decision 15's C, the tree's head holds the label `Layers`, which
  every option of decision 14 needs, the frame's label, and today's
  Components count line, such as "12 instances · 5 components". The head
  also takes the waiting and unavailable states of the Components section.
  Cal's answer A of 2026-12-04 to
  [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md) adds one line to the
  head, which says that element details are loading. The three design calls
  of 2026-12-04 below give its copy, `Loading element details…`, and its
  places. They also give the rows while it shows and the saved states of
  this pending state. So the tree needs no new copy beyond its label and
  that line.
- Design call (2026-12-04): the line of Cal's answer A reads
  `Loading element details…`, as the product's other loading lines read,
  such as `Loading props…`, `Loading usage…`, and `Loading preview…`. It
  stands in the Layers head and in the Selection section. Reason: Cal's
  answer A puts the line in both places, and the line
  `Element details aren’t available for this frame.` already gives its
  place. The orchestrator of Milestone 26 made this call. Milestone 27
  states it. Milestone 19 builds the line in the Layers head, and Milestone
  18 builds it in the Selection section. Milestone 21 gives its state in the
  Layers model.
  - In the Layers head, the line stands where the line
    `Element details aren’t available for this frame.` stands, below the
    usage line. It shows while the usage is ready and the frame's element
    details load, from the frame's first show in Inspect. It is a polite
    status, as the waiting line `Waiting for the component preview.` is.
  - The line ends when the frame has element details. It also ends when the
    frame has none, for any reason that `docs/protocol/mokly-viewer-layers.md`
    lists for a frame without element details. These reasons are no element
    methods, a missing map, a map that fails the map checks, and a failed
    runtime check. The line `Element details aren’t available for this frame.`
    then replaces it. A later read of the map, after a failed read that can
    pass, shows the loading line again until that read ends. So the line
    shows only while the viewer reads the frame's map or runs its checks.
  - The Selection section shows the line whenever the Layers head shows it,
    in every state of the section: with nothing selected, with an instance
    selected, and with a frame of a variant set selected. Both lines then
    describe the frame that the tree lists. The line stands directly below
    the section's head in each state, so with nothing selected it stands
    above the hint `Click an element on a frame to inspect it.`, which stays.
    It is a plain note, so a screen reader announces the loading once.
    Reason: one place and one condition serve every state of the section. A
    reader whose click selected nothing looks at the Selection section and
    reads the reason first. A selected frame needs the line too, because a
    click in that frame outside every component also waits for the check.
    The orchestrator of Milestone 27 asked where the line stands on
    2026-12-04. The options were the line with an instance selected only as
    A, also with nothing selected above the hint as B, and B with a selected
    frame of a variant set as C. The orchestrator of Milestone 26 chose C.
  - The Layers head and the Selection section take `Loading element details…`
    and `Element details aren’t available for this frame.` from one source,
    the viewer's state of the frame's element details, so the two places
    cannot disagree. The orchestrator of Milestone 18 stated this here on
    2026-12-08 (review finding 304), in place of a sentence in each
    milestone step.
- Design call (2026-12-04): while element details load, the tree lists the
  component rows alone, below the count line, as for a frame without element
  details.
  - The component rows nest as the usage ranges nest on the page. Each row
    selects its component at once. With nothing selected, every component
    row stands closed.
  - When the check passes, the element rows join the tree. Each row that the
    reader opened stays open, and the element rows open at the default depth
    and on the selection's path.
  - When the loading line ends without element details, the line
    `Element details aren’t available for this frame.` replaces it, and the
    rows stay.
  - Reason: the element rows come from the map, whose numbers can point at
    the wrong elements until the check passes. The usage records give the
    component rows, so component clicks and component rows work at once. The
    rows on the same frame stay as the reader left them, under the design
    call of 2026-12-03 above on the tree's frame. The orchestrator of
    Milestone 26 made this call. Milestone 27 states it, Milestone 21 built
    it in the Layers model, and Milestone 19 shows it in the tree.
- Design call (2026-12-04): the pending state is two saved states of the
  Layers page's default screen, in both viewports.
  - `design/canvas/layers/default/loading`: Welcome on Inspect with nothing
    selected, right after Inspect opens, when every frame first shows in
    Inspect and loads its element details. Only a runtime transition reaches
    it, as for `design/canvas/components/inspection`. The section "Loading
    State Retries" of `docs/protocol/mokly-shell-design-inventory.md` lists
    such states.
  - `design/canvas/layers/default/loading-selected`: the View details Action
    selected on Mobile · Light while element details load. The row
    `Action · details` of the first state opens it.
  - Reason: the Layers page `design/canvas/layers` holds five screens, the
    cap of the `mockups` skill: `default`, `element`, `slot`, `components`,
    and `sheet`. The default screen already holds the other states of
    Inspect on Welcome. The orchestrator of Milestone 26 made this call.
    Milestone 26 draws the states, and Milestone 27 lists them. Milestone 21
    built their state in the Layers model, and Milestones 18 and 19 show the
    line.
- Design call (2026-12-03): a view without a registered component shows the
  line "No registered components are used in this view." in the tree's head,
  above its element rows. Reason: decision 15's C gives the head the
  Components section's states, and this is its empty state.
- Design call (2026-12-03): a frame that holds no page, such as the frame of a
  removed variant, shows the head's unavailable line "Component inspection is
  unavailable for this view." The tree keeps the frame that holds the
  selection. Reason: decision 15's C gives the head the Components section's
  unavailable state.
- Design call (2026-12-03): the tree and the details share Inspect's height
  at a separator that the reader drags. Reason: the navigation design gives a
  deep tree a size that the reader sets
  (`docs/protocol/mokly-shell-design-navigation.md`, section "Catalogue
  Panel"). A fixed share alone gives a deep path no more room. A tree that
  folds to its head leaves the tree out of view, which decision 14's B keeps
  in view.
  - The tree's scroll region starts at two fifths of the panel's body. It
    takes less while its open rows need less.
  - The separator keeps the tree's head and three rows above it, and the head
    of the Selection section below it.
  - The shell keeps the reader's split for each origin, as it keeps the
    catalogue's width.
  - The details scroll apart from the tree, so a new selection still scrolls
    them to the Selection section, as it scrolls Inspect today.
  - The Inspect sheet of the compact layout has no separator, because the
    sheet's grabber already takes a drag. Its tree takes up to two fifths of
    the sheet's body at each sheet height, and less while its open rows need
    less.
- Design call (2026-12-03): rows indent 12px for each level from an 8px root
  inset. A row draws one faint 1px guide for each ancestor level, as the
  catalogue tree draws its guides. A row's name never wraps and never ends in
  an ellipsis. When the open rows are wider than the tree's region, the
  region scrolls sideways, and a selection scrolls its row's start into view.
  The hover fill and the selected fill of a row span the region's whole
  scroll width.
  - Reason: the reader cannot widen the right panel, so an ellipsis would
    leave a deep row almost no name. A sideways scroll keeps every name whole
    at every depth, as browser developer tools do in a narrow pane. The step
    is 12px, not the catalogue's 16px, because a page nests deeper than a
    catalogue.
  - In the example's static build of 2026-12-03, the deepest element of a
    product view sits at a median depth of 5 levels and at most 9. That of a
    design mockup sits at a median of 17 levels and at most 23. At 17 levels,
    the indent is 200px with a 12px step and 264px with a 16px step, in a
    panel of 312px. The numbers are in
    `.context/element-inspection/milestone-16/depth-measurements.md`.
- Design call (2026-12-03): the Selection section shows no path and no
  children. The tree directly above it shows both, open on the selection's
  path. The owner chip stays the quick way to the holding component. Reason:
  decision 15's C keeps one structure in one shape. A text path would repeat
  the tree's open rows in the same panel, in the Inspect sheet of a phone
  too.

#### Decisions 2 and 7 inside Inspect

- The click rules of decision 2's F and decision 7's D apply in Inspect only.
  They apply to every click but a modified or a middle click on a marked link.
- The first click selects the innermost component under the pointer. A later
  click selects the element under the pointer when that component is the
  selected component or the component that holds the selected element.
  Otherwise it selects that component. A click outside every component
  selects its element at once. Before the frame's runtime check passes, such
  a click selects nothing, and Inspect shows that element details are
  loading. Cal's answer A of 2026-12-04 in the section "Delivery" sets this.
  - Note of 2026-12-04: under Cal's answer A of that day to item 141,
    [the item `second-click-on-instance-text-leaves-it.md` at commit `e5871be8f`](https://github.com/mokly-ai/mokly/blob/e5871be8f82bb978f00fedb31f1a1929975f3a93/plans/follow-ups/second-click-on-instance-text-leaves-it.md), the later
    click selects the element under the pointer only when that component
    holds the element. Otherwise the selection stays. The section "Clicks" of
    `docs/protocol/mokly-viewer-element-selection.md` states the rule.
- Design call (2026-12-02): the element selection page drops "a click outside
  every link". Reason: under the Inspect state, no unmodified click follows a link.
- Hover outlines what the next click selects, and a phone draws no hover, as
  the element selection contract says.
- Under decision 16's B, the chip and the pill name the holding component,
  and the tree nests by it. Under decision 17's C, Escape from a nested
  component selects the component that holds it, and Escape from an
  outermost component clears the selection. Under decision 15's C, the
  Layers tree replaces the keyboard path of the Selection section.
- While Highlight components is on, a click selects components only, as the
  contract says.
- A frame without element details keeps its component clicks. A click
  outside every component then selects nothing.

#### The host features of decision 5

- Design call (2026-12-02): the host features keep their rules in every mode,
  except a host highlight in Browse, which only draws under decision 21's A.
  Hover and click events carry `element`. The element pick, element markers,
  element highlights, and scroll to an element work in Browse, Inspect, and
  Changes. Reason: they follow the instance features, which work in either
  tab today.
- A host pick takes the click in every mode and stops its link, as today.
- Markers show in Browse too, so a host's comment pins stay on the page while
  the reader browses.
- Under the chosen options, the change adds no viewer prop, no event, and no
  slot.

#### How the frame stops links in Inspect

- Under decision 20's A, a frame learns that Inspect is on through an
  optional `MountedFrame` method, such as `inspect(on)`, and one wire
  message, in the pattern of `canvasScroll(forward)`. The message goes into
  wire version 6 with the element messages, before the merge into `main`,
  under Cal's answer A of 2026-12-03 to review finding 102.
- The calls above still hold in the Inspect state. A modified or a middle
  click on a marked link opens a new tab, whatever its target, and Escape
  steps up the selection.
- Design call (2026-12-03): an Escape that steps up the selection keeps its
  frame active, as an Escape that ends Highlight components or a pick keeps
  it today (`docs/protocol/mokly-shell-canvas-active-frame.md`, section "Which
  Frame Is Active"). Every other Escape keeps today's rule for the active frame. The
  rule covers the element steps of decision 2 and the component step of
  decision 17's C. Reason: the canvas stage already keeps the frame active
  for an Escape that keeps the selection, and a selection makes its frame
  active. A step that leaves the selection in the same frame then keeps the
  wheel on that frame's page. Milestone 17 states the rule, and Milestone 8
  builds it.
- Decision 20's A settles the open note of 2026-12-02 on presses. The call
  above on clicks did not cover a press, which keeps its default action, so
  a press could focus a text field, open a `select`, or drag a range
  (`docs/protocol/mokly-frame-canvas-input.md:109-113`). The Inspect state
  also stops the default action of each unmodified primary press, so a press
  in Inspect does none of these.

#### Changes

- Design call (2026-12-02): Changes keeps its rules. A click selects nothing,
  and links act in each compare mode as they do today. The chosen compare
  mode shows only while Changes is selected, so Browse and Inspect show the
  current frames. Reason: the canvas selection contract says this of Inspect
  today, and Changes compares.
- The Layers tree is a part of Inspect, so Changes does not show it.

#### Phone and compact layout

- Under decision 13's A, the dock names the selected tab: Browse, Inspect, or
  Changes. It opens the panel sheet, and the sheet's tab strip switches the
  mode.
- Design call (2026-12-03): the dock's Browse control draws an open eye.
  Reason: it is a plain glyph, and design tools use it for a preview mode in
  which links follow. Milestone 18 gives the package dock the same glyph.
- Design call (2026-12-02): a tap in Browse acts on the page, and a tap in
  Inspect selects. The pill above the dock shows in Inspect only, and a phone
  draws no hover in either mode. Reason: the compact layout contract and the
  element selection contract.
- Under decision 14's B, the panel sheet holds Inspect as the wide panel
  does. This Inspect sheet holds the tree at its top and the details below
  it. The catalogue sheet holds the catalogue alone, as today. The design
  call of 2026-12-03 on the tree's height, in "The Layers tree", covers the
  sheet too. The sheet has no separator. Its tree takes up to two fifths of
  the sheet's body, and less while its open rows need less.
- Under decision 19's A, every frame of the compact layout stays active, so
  a swipe scrolls the page in both modes once the page takes input. Under
  Cal's answer B of 2026-12-04 to item 129,
  [the item `inspect-protection-during-replacement.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/inspect-protection-during-replacement.md), a frame's page
  in Inspect takes no input until the frame applies its Inspect state.
- On 2026-12-04 Cal chose option C of item 144,
  [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md). On a phone, when the
  reader selects in the open panel sheet, or opens the panel sheet over a
  selection, the canvas pans so that the selection's box, its tags, and the
  highlight labels at its depth stand above the sheet. A selection made in an
  expanded sheet first lowers the sheet to its compact height. Under a call of
  2026-12-04 in "Design calls of Milestone 27", the pan covers the panel sheet
  in the Browse tab and in Inspect. The section "Compact Layout" of
  `docs/protocol/mokly-shell-device-chrome.md` states the rule. The strip is
  the canvas between the bottom of the entry bar and the top of the compact
  sheet. The calls below settle the details of the answer.
  - Design call (2026-12-04): a selection fits when its marks fit between the
    bottom of the entry bar and 8px above the top of the panel sheet at its
    compact height. For a selection that fits, the pan moves the canvas the
    least distance that puts them there. When they already stand there, the
    canvas does not move. When the entry bar covers any of them, the canvas
    moves down until their top meets the bar's bottom, and no artboard draws
    that case. The pan follows the sheet's top at every phone height. Reason:
    a least pan keeps the most of the canvas where the reader saw it, as the
    frame's scroll into nearest view does under `scrollTo` in
    `docs/protocol/mokly-frame-adapter.md`. The 8px repeats the gap between a
    box and its size tag, and it keeps the size tag off the sheet's edge and
    its shadow. In a build of commit `f44456779` at 390 × 844, the strip
    holds 234.6px. The tallest redrawn marks, of the selected Default · Light
    frame of `design/canvas/browse/variant`, take 223.4px, so they fit with
    the gap. Rejected for a selection that fits: marks centred in the strip
    and marks at the top of the strip, because both move the canvas further
    for no gain in view, and a pan with no gap, because the size tag then
    touches the sheet's edge. On 2026-12-05 Cal chose option A of
    [the item `selection-taller-than-sheet-strip.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/selection-taller-than-sheet-strip.md) for a selection
    that does not fit: the pan puts its name tag, or a selected frame's
    label, at the top of the strip, and the lower part of its marks stays
    under the sheet. A sibling's highlight label that stands higher than the
    name tag can leave the strip. So since that day the call covers every
    selection. The orchestrator of Milestone 30 made this call. The section
    "Compact Layout" of `docs/protocol/mokly-shell-device-chrome.md` states
    it. Milestones 18 and 19 build it.
  - Design call (2026-12-05): the anchor of Cal's answer A is the top of the
    selection's own name tag, or of a selected frame's label, and the top of
    the strip is the bottom of the entry bar, with no gap. Reason: Cal's
    option A names the name tag or the frame's label and the top of the
    strip, and the fit test already ends the strip at the bar's bottom.
    Rejected: a gap below the entry bar, because it puts more of the marks
    under the sheet, and the top of the highest highlight label, because the
    answer names the selection's own tag. The orchestrator of Milestone 30
    made this call. The section "Compact Layout" of
    `docs/protocol/mokly-shell-device-chrome.md` states it. Milestones 18 and
    19 build it.
  - Design call (2026-12-04): the canvas keeps its pan when the sheet expands
    or closes. So an artboard that draws the expanded sheet over a selection
    draws the canvas where the pan above the compact sheet left it.
    `design/canvas/layers/default/highlight-nested-closed` draws the same pan
    as `design/canvas/layers/default/highlight-nested`, because it exists only
    as the destination of Close panel of that state. Reason: no rule moves the
    canvas when the sheet expands or closes. Rejected: a canvas that returns
    to its rest position when the sheet closes, because no rule asks for that
    move, and it would add behaviour at a boundary that no requirement covers.
    The orchestrator of Milestone 30 made this call. The section "Compact
    Layout" of `docs/protocol/mokly-shell-device-chrome.md` states it.
    Milestones 18 and 19 build it.
  - Design call (2026-12-04): a closed state that also stands for a tap on the
    canvas keeps the stage's rest position. These states are
    `inspect/selection`, `inspect/selection/primary`,
    `inspect/selection/secondary`, `inspect/selection/toolbar`, and
    `layers/element`, under `design/canvas`. Close panel of `elements/hover`,
    `layers/sheet`, `elements/hover/nested`, `layers/element/hover`, and
    `inspect/sections` keeps opening them. Under the call above, the product
    keeps the pan after the sheet closes. So after Close panel of a panned
    state, the product's canvas stands higher than these drawings. Reason:
    each of these states draws a selection that a tap made with no sheet, the
    canonical way to reach it, and it keeps that place. Rejected: a second
    closed state for each panned open state, because it adds saved states that
    differ only in the place of the canvas, and a Close panel drawn as a
    picture, because it deletes links that work. The orchestrator of Milestone
    30 made this call. Milestone 30 draws it.
  - Design call (2026-12-04): nine artboards that drew a selection under the
    expanded sheet now draw the compact sheet: `layers/components`,
    `elements/path`, `elements/path/actions`, `elements/unavailable`,
    `components/usage`, `elements/hover`, `elements/hover/nested`,
    `layers/element/hover`, and `inspect/sections`, under `design/canvas`. On
    a phone, `inspect/sections` opens its details at the Usage section. Its
    phone details reach Usage through `scroll-initial-target`, which only
    Chromium supports, and
    `plans/follow-ups/design-panels-scroll-only-in-chromium.md` records that
    limit and its fix after the merge. Reason: each state shows the
    selection right after the reader made it or opened the sheet over it,
    and a sheet then opens at its compact height.
    At that height, each sheet still shows the point of its state: the tree,
    the Selection section, or the Usage section. Rejected: a new compact saved
    state beside an expanded `inspect/sections`, because it adds a state and
    its links for what the compact sheet already shows. This call replaced,
    on 2026-12-04, the call that kept the expanded sheet of
    `inspect/sections` as the later state. Finding 1 of the review of pull
    request #727 showed that the pill and the dock of
    `design/canvas/inspect/selection` opened that state, though a sheet opens
    at its compact height. The orchestrator of Milestone 30 made this call.
    Milestone 30 draws it.
  - Design call (2026-12-04): a tap on the canvas above the open panel sheet
    does not pan. The rule names a selection in the open sheet and a sheet
    that opens over a selection. A tap selects at a point that the reader
    sees, and the Selection section of the open sheet gives the size of the
    box. No artboard draws this case. Reason: Cal's reason for the rule is
    that the sheet otherwise hides the selection that the reader just made,
    and a tap in view hides no selection. A pan also moves the point that the
    reader just pressed. Rejected: a pan for every selection while the panel
    sheet is open, because it moves the canvas under the finger. The
    orchestrator of Milestone 30 made this call. The section "Compact Layout"
    of `docs/protocol/mokly-shell-device-chrome.md` states it. Milestones 18
    and 19 build it.
  - Design call (2026-12-04, changed on 2026-12-05):
    `design/canvas/stories/failed` and its saved state
    `design/canvas/stories/failed/inspect` state nothing about the pan, and
    the shared pan places them. In a build of commit `f44456779` at
    390 × 844, their selected frame needs 239.0px with its label and its size
    tag. The label starts at y 113.0, the box spans y 132 to y 324, and the
    size tag ends at y 352.0. The strip holds 234.6px, so the marks do not
    fit, even with no gap. Since Cal's answer A of 2026-12-05 to
    [the item `selection-taller-than-sheet-strip.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/selection-taller-than-sheet-strip.md), the canvas pans
    them 13.0px at 390 × 844, until the frame's label meets the bottom of the
    entry bar. Their marks then span y 100.0 to 339.0, and the compact sheet
    covers 4.4px of the size tag. From a phone of about 390 × 879 their marks
    fit, and the least pan with the 8px gap places them. Reason: Cal's
    answer A sets the place of a selection that does not fit, and the shared
    pan draws it in every state. On 2026-12-04 the call kept the two states
    at rest at 390 × 844, because no answer said which part of such a
    selection the pan shows. It rejected a pan under one option of that item
    before Cal answered. It also replaced the statement of the two states
    that they draw no pan at any phone height, after finding 2 of the review
    of pull request #727. The orchestrator of Milestone 30 made this call.
    Milestone 30 draws it.
  - Design call (2026-12-04, changed on 2026-12-05): in the mockups, the
    shared stage draws the pan by default. Each stage that draws a selection
    pans it in a mobile render while the panel sheet of the Browse tab or
    Inspect is open, at every phone height. Only `highlight-nested-closed`
    states that its canvas keeps the pan with the sheet closed. At 390 × 844
    the canvas pans only in the states that need it. On 2026-12-04 it panned
    in ten states: nine with the open panel sheet, and
    `highlight-nested-closed`. Reason: the product pans by its rule wherever
    the sheet would cover the marks, so a default draws the rule in each
    state, also in a state that a later milestone adds. A first build in which
    each artboard stated its pan left about 20 states unpanned at 390 × 664,
    where the compact sheet then covered 3.3px to 3.7px of their size tags.
    Rejected: a statement in each artboard that needs the pan, because a state
    that needs no pan at 390 × 844 then breaks the rule on a shorter phone,
    and a new artboard can forget it. On 2026-12-04 the default also got a
    fit test. It applies the least pan only while the selection's marks fit
    between the bottom of the entry bar and 8px above the compact sheet, at
    the current phone height. Until 2026-12-05, marks that did not fit kept
    the canvas at rest, because no rule moved the canvas for such a
    selection. Rejected then: a pan of every selection, which at 390 × 664
    moved the top 61.6px of the marks of `design/canvas/browse/variant`
    above the bottom of the entry bar, and a fit height in each artboard,
    which must change with the frame or its tags. Finding 2 of the review of
    pull request #727 led to the fit test. Changed on 2026-12-05: under Cal's
    answer A of that day, marks that do not fit pan until the top of the
    selection's own name tag, or of a selected frame's label, meets the
    bottom of the entry bar. At 390 × 844, `design/canvas/stories/failed` and
    `design/canvas/stories/failed/inspect` then pan 13.0px each, so the
    canvas pans in twelve states there. At 390 × 664,
    `design/canvas/browse/variant` then pans 13.0px, to y 100.0 to 323.4, and
    the compact sheet covers 53.6px of its marks. The orchestrator of
    Milestone 30 made this call. Milestone 30 draws it.
  - Design call (2026-12-08): a new canvas selection that follows a press
    inside the open panel sheet pans, whether the press names the selection
    or causes it. An example of a caused selection is a press that makes the
    canvas show and select another frame. Reason: the rule says "when the
    reader selects in the open panel sheet", and a selection that the
    reader's press in the sheet causes is such a selection. The call of
    2026-12-04 above that rejects a pan for every selection while the sheet
    is open rests on a tap on the canvas, which moves the canvas under the
    finger. A press in the sheet does not touch the canvas, so that reason
    does not hold for it. Rejected: a pan only for a selection that the press
    names, because a caused selection then stays under the sheet. Milestone
    18 requests the pan from each control of the sheet that names a
    selection, and Milestone 19 gives its Layers rows a request in the same
    way. Option C of `plans/follow-ups/sheet-pan-for-caused-selections.md`
    builds the call in a branch after the merge: the shell root records a
    press inside the open panel sheet, and the next new canvas selection
    pans. Option B of
    `plans/follow-ups/sheet-pan-press-record-outlives-requests.md` goes into
    the same branch, because both change the press record. The section
    "Compact Layout" of `docs/protocol/mokly-shell-device-chrome.md` states
    the rule, and its status line names the missing pan. The W-440
    orchestrator made this call, under the process of 2026-12-05.

### Public API

- Under decision 5, `@mokly/viewer` exports an `ElementRef` with the scope
  fields of `InstanceRef`, the document key of its view, and the element
  number.
- Hover and click events report the element under the pointer beside the
  instance. `startPick` takes an element target, and `onPickEnd` reports the
  picked element.
- A `ViewerMarker` can name an element. Hosts can highlight elements and
  scroll to an element, as they do for instances. The marker states and the
  refresh rules follow the marker contract.
- `MoklyViewerProps` gains the optional host transport of decision 6.
- The docs milestone sets the exact types.
- Mokly Cloud's app passes no inspection feature to the viewer today
  (`packages/app/src/viewer/published.web.tsx:140-150`). It passes the
  transport for a private catalogue in Milestone 10.

### Element references

- An `ElementRef` names an element of one document. The viewer accepts it
  only on a mounted frame of that document key. Otherwise a marker reports
  unavailable, and a highlight or a scroll rejects with `missing-instance`,
  as for an absent instance key. Design call (2026-12-01): the document
  key belongs to the reference. A host then cannot name an element of
  another build by mistake, and the key names the map of the build.
- A host that keeps a reference across builds aligns the two maps with the
  alignment crate of decision 3. It passes the later element number to the
  viewer. The viewer runs no alignment.
- Each map row gains a 32-bit digest of the element's own text: its child
  text nodes, with whitespace collapsed. The digest holds no text. The docs
  milestone names the hash.
- Each map holds a region table. For each region index it gives two values:
  - the kind: the entry root, an instance, or a slot;
  - the instance key or the slot key.
- Under Cal's answer D of 2026-12-04 to
  [the item `region-placement-repeats-region-order.md` at commit `43b972adb`](https://github.com/mokly-ai/mokly/blob/43b972adb579d612c5058ba98ecc127ab1d45d44/plans/follow-ups/region-placement-repeats-region-order.md), the table holds
  no third value, the placement among the regions with the same key. The
  alignment counts that placement from region order. Under his answer B of the
  same day to [`layers-region-without-elements.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-region-without-elements.md), each region
  that holds no element also records its place. The place is its parent
  element and its position among the children of that parent. Milestone 25
  builds both in one change of the map format.
- Design call (2026-12-01): the region table goes in the map, so that the
  alignment needs only two maps and no entry details.
- The alignment pairs regions by key and placement. Inside a pair it
  anchors unchanged runs of rows first. It accepts one changed row between
  two anchors as present and changed. Then it pairs unique `id`s, then
  unique tag and text digests, and last it accepts a scored guess above a
  minimum and with a lead.
- Each earlier element gets one result:
  - present, or present with a changed row;
  - moved;
  - matched, which is a guess with its score;
  - changed, when the owner exists;
  - missing, when the owner is gone.
- Each later element serves at most one earlier element.
- Design call (2026-12-01): integer weights and thresholds, so that every
  platform gives the same answer. The docs milestone sets them from a test
  corpus, and starts from the thresholds of region pairing.
- Design call (2026-12-01): a new crate, `mokly-element-match`, holds the
  alignment and depends only on `mokly-model` and `thiserror`. A host then
  links the matcher without the render core, and the core holds no code that
  no core path runs.
- Design call (2026-12-09), the W-440 orchestrator, after the round 5 review
  of the branch: the dependency record of the `dependencies` skill for the
  direct dependency `thiserror` of `crates/mokly-element-match/Cargo.toml`.
  - **Dependency:** `thiserror` 2.0.21, a crate, with its default features.
    It is a direct dependency of the new crate `mokly-element-match`.
  - **Need:** it derives `Display` and `std::error::Error` for `AlignError`
    in `crates/mokly-element-match/src/work.rs`. The `rust` skill defines
    the errors of each crate as `thiserror` enums.
  - **Candidates:** hand-written `Display` and `Error` impls. They lost,
    because they break the error rule of the `rust` skill and repeat what
    the derive gives. `anyhow` lost, because a library error must be a typed
    enum that a host can match.
  - **Signals:** checked on crates.io on 2026-12-09. The latest release is
    2.0.21, of 2026-09-23. David Tolnay owns the crate. It has about 2.07
    billion downloads, and about 627 million in the last 90 days. The
    RustSec advisory database has no advisory for it.
  - **Brings:** none. `mokly-model` already depends on `thiserror` 2.0.21,
    so each build of `mokly-element-match` already holds it.
  - **Artifact needs:** none. The crate has no native code.
  - **Licence:** MIT OR Apache-2.0. No binary links `mokly-element-match`
    today, and each binary already holds `thiserror` through other Mokly
    crates, so the notices do not change.
  - **Consumers inherit:** none, because `mokly-element-match` does not
    publish, and `mokly-model` already turns on the same default features.
- No `mkc-` crate depends on `mokly-element-match` today. Since #750,
  `mkc-api` depends on `mokly-link`, which depends on `mokly-model`
  (`crates/mkc-api/Cargo.toml:75`). The repository rules allow such a
  dependency, and the cloud's artifact compatibility page names the crate as
  a documented export.
- Serve and the static shell render no host markers, so they need no
  alignment.

### Host transport

- When the host gives a transport, the viewer passes each of its own reads
  to it: element maps, comparison documents, and previous versions. It
  passes the URL, the abort signal, and the kind of read.
- The viewer keeps every check that it makes on a response today: the final
  origin, the status, the content type, and the size limit. Design call
  (2026-12-01): the checks stay in the viewer, so that a host transport
  cannot weaken them.
- Without a transport, an embedded viewer's reads keep
  `credentials: "omit"`, and the standalone shell keeps
  `credentials: "same-origin"`.
- Mokly Cloud's app passes a transport for a private catalogue only. It
  sends the catalogue cookie. A 401 runs the access exchange once more and
  repeats the read once. Reads at the same time share one exchange. Its
  detail reads already work this way.
- The app's private comparison overlay goes. A read that still fails shows
  the package's own failure state. Design call (2026-12-01): no app overlay
  for a failed private read, because the package's failure state already
  names the failure. Review finding 6 of the transport branch removed the
  name of its control on 2026-12-02, because a removed previous version's
  failure state offers no Try again.
- The web fonts of a private comparison document still load without the
  cookie. The cloud viewer doc states that limit, and a follow-up item
  records it.

### Cloud

- The catalogue server serves any uploaded path, so it serves the maps with
  `no-cache` and `application/json` without a code change. The request-class
  table of `docs/protocol/cloud/catalogue-hosting.md:73-90` and the paths
  table of `docs/protocol/cloud/mokly-artifact-compatibility.md:137-152` gain
  a row.
- The receiver accepts the new files without a change. Each map counts toward
  the limit of 60,000 files for each upload.
- The contract fixtures that hold the export and the probe change, and
  `cargo xtask mokly-fixtures` regenerates them. The export archive must stay
  under 640 KiB, and it is about 513 KiB now.
- The runbook `docs/ops/mokly-release-cutover.md` covers the frame upgrade.
- Since #677, the catalogue server serves the probe of its own deploy. After
  this branch merges into `main`, every cloud publication gets its version 6
  probe. Desktop releases with a version 5 adapter show the frame error
  until they update under [Screen Frames](../docs/protocol/cloud/desktop-app.md#screen-frames).
  The [previous wire version follow-up](./follow-ups/frame-probe-answers-previous-wire-version.md)
  holds the later fix.
- Private catalogues read their maps, comparisons, and previous versions
  through the host transport, so the private artifact limit of
  `docs/protocol/cloud/viewer.md:29-55` narrows to the web fonts of
  comparison documents.
- Four follow-up items name that limit or its cause. The milestone that
  edits their protocol section updates each one, as the `plans` skill
  says:
  - `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`
    narrows to its blocked-cookie question;
  - the item on the private comparison overlay went with the overlay.
    Milestone 11 deleted it, and
    [its last version](https://github.com/mokly-ai/mokly/blob/fc2dd0a5399209c30a87c42177d38bd1e3659115/plans/follow-ups/private-comparison-overlay-blocks-current.md)
    holds its facts;
  - `plans/follow-ups/private-frames-break-after-cookie-expiry.md` keeps
    its frames question and links the transport;
  - `plans/follow-ups/viewer-credential-rule.md` keeps its rule for a
    viewer without a transport.

### Design calls of Milestone 2

The docs implementor made these calls on 2026-12-01, and the protocol pages
state them. Each settles a detail that the decisions above leave open.

- The map is one canonical JSON object with one string table, in first-use
  order, and tuple rows, so equal maps have equal bytes.
- Region `n` of the map's region table is region `r-n` of the usage records.
- The tag checksum and the text digest are 32-bit FNV-1a over UTF-8, because
  the probe computes FNV-1a in a few bytes. The own text joins the child text
  nodes, collapses ASCII whitespace, and trims. Cal's answer C of 2026-12-04 to
  [the item `tag-checksum-work-bypasses-budget.md` at commit `43b972adb`](https://github.com/mokly-ai/mokly/blob/43b972adb579d612c5058ba98ecc127ab1d45d44/plans/follow-ups/tag-checksum-work-bypasses-budget.md) changes the tag
  checksum, as the section "Frames" says.
- Serve answers maps with `no-store`, as the index and the details. A failed
  map read emits no `onError`.
- A mount offers five optional element methods, and the viewer uses them only
  when a mount has all five. Wire version 5 adds six messages, with the
  bounds of the instance messages.
- A click event keeps its instance and carries the element beside it, which
  stays empty until the frame's map is loaded and checked.
- `startPick` takes an `"instance"` or an `"element"` target. One highlight
  shows at a time, across instances and elements.
- The transport carries element maps, comparison documents, and previous
  versions only. A new `transport` prop remounts nothing.
- Alignment compares rows by tag, namespace, `id`, `class`, and text digest,
  not by source location.
- The control render response carries the map of its temporary document.
  Review item 80 of the core maps branch replaced this call on 2026-12-02:
  the map is a file of the preview bundle, as the next section says.

### Design calls of the core maps review

The orchestrator made these calls on 2026-12-02 on round 1 of the review of
the core maps branch. Each keeps a rule that the decisions above already state.

- An element map never fails the delivery of its view. A map above the 64 MiB
  file limit is left out in every delivery path, and a control preview
  leaves out a map that would pass its 32 MiB budget.
  Reason: a view without a map is already normal, and graceful handling asks
  the build, the publication, and the preview to go on. Review item 21,
  option E.
- The alignment reserves every unique `id` and text pair first, and accepts a
  positional pair only when neither end has a conflicting reservation.
  Reason: decision 3 chose certain answers only where they are certain, and a
  wrong certain pair is worse than a guess. Review item 41, option B.
- A certain text move needs non-empty text and the same tag and namespace. A
  row without text moves as certain only when its tag and namespace occur once
  among the rows without text of each region, and its `id` and class did not
  change. Reason: the empty digest and a shared tag alone certified unrelated
  replacements. Review item 42, option D.
- The pairs of that rule for rows without text join the reservations too,
  beside the unique `id` and text pairs. Reason: the same as for item 41.
  The fix of review item 76 made this call.
- A pair by position between two anchors needs the same tag and namespace.
  Inside one namespace, a tag change stays certain only when both rows have
  the same non-empty text, or when the next anchor is a child of both rows.
  The class does not count. Reason: an `img` replaced by a `video` got a
  certain match. Review item 75, option D.
- When several earlier elements qualify for one later element in the scored
  stage, the strongest claim wins only when it leads the other claims for
  that element by the lead, and otherwise every claim stays `changed`.
  Reason: the stage already accepts a guess only with the minimum and the
  lead. Review item 78, option B.
- No HTML `template` gets an element number, attached as a shadow root or
  not, and its content gets none. The frame follows the same rule. Reason:
  the browser removes an attached shadow template from the page, so the map
  and the frame disagreed. Review item 48, option D, fixed before the merge
  because the numbering is part of a stored format.
- A control render keeps its element map as a file of its preview bundle,
  and its response carries no map. The viewer reads that file on the first
  element interaction of the preview's frame, as it reads other maps.
  Reason: the response carried and the viewer copied a map that no code
  read. Review item 80, option E, built in Milestone 7. The answer to review
  finding 95 of 2026-12-03 moved that read, as for other maps, to the
  frame's first show in Inspect.

### Design calls of Milestone 5

The orchestrator made these calls on 2026-12-02. Each keeps a rule that the
decisions above already state.

- The viewer ignores a frame click whose instance key is null, before it
  changes any state, until Milestone 7 adds the element selection. Reason:
  the frame contract adds such clicks, and the viewer stays as it was when
  they sent no event.
- The frame probe sends no `element` and no click without an instance key
  until Milestone 6, and only `sameOriginAdapter` gives the shared runtime
  its element inspection. Reason: the element messages need the wire
  version of the design call in Milestone 6, and the earlier wire versions
  need a key on each click.

### Design calls of Milestone 22

The orchestrator of Milestone 22 made these calls on 2026-12-03. Each applies
an answer of Cal of 2026-12-03 and adds no rule beyond that answer.

- Finding 95, A: an event uses the values that element requests use. These
  are the count and the tag checksum of the mount's last runtime check, when
  that check passed. A failed check clears them. Reason: events and requests
  then follow one rule, and a host never gets a number that a request
  rejects.
- Finding 100, C: in wire version 6, `boundaries` and `element-boundaries`
  accept the field `more: true`. Each part is one message under the message
  cap. The parts of one list share its `requestId`, and each part except the
  last carries `more`. A list that fits one message keeps one reply without
  `more`. An instance boundary can continue in the next part, which then
  starts with the same key. An element boundary never splits, because its 64
  boxes always fit one message. Each part holds at least one boundary. The
  host joins the parts in order and applies every list rule to the joined
  list. Reason: one optional field keeps the usual reply as it is and costs
  the fewest probe bytes. Parts of one JSON text were rejected, because the
  host would then parse JSON from inside a string.
- Finding 100, C: the reply limit of five seconds runs from the request to
  its last part. Reason: the probe sends every part at once, so the rule
  needs no second timer.
- Finding 99, G: a call that a newer call of the same kind replaces before
  its request goes out resolves at once, with no request. Reason: the newer
  call holds the newest state and gets its outcome, and a rejection would
  report an error for a valid call.
- Finding 99, G: when a reply comes, the channel sends the waiting state of
  that kind, also when it equals the state of that reply. Reason: each call
  that no newer call replaces then gets the probe's own answer, and a burst
  still sends at most two requests of one kind.
- Finding 99, G: states that wait for a slot go out in the order of their
  calls. The subscription sends the newest listeners and event set when its
  request goes out. A waiting call rejects with the code of the pending
  requests when the mount is disposed or times out. Reason: a usage update
  then reaches the probe in its own order, the stop, the highlight, and then
  the subscription, and no call waits after its mount ends.
  - Cal's answer D of 2026-12-04 to item 121, a replaced call that broke the
    order of a usage update, adds an exception to this order of the slots. A
    newer call that replaces a waiting call of a usage update takes over its
    place. Milestone 27 states it, and Milestone 20 built it.

### Design calls of Milestone 17

The orchestrator of Milestone 17 made these calls on 2026-12-03, and the
protocol pages state them. Each settles a detail that a decision or a design
call above leaves open. The briefs and the reports of the docs implementors are
in `.context/element-inspection/m17/`.

- In-shell navigation to an entry without the kept tab selects the Browse tab.
  Reason: every entry has the Browse tab, and decision 18's A opens it first.
- The element selection page, the element map page, and the cloud's catalogue
  hosting page state the map load rule of Cal's answer A to finding 95. After
  a failed read that can pass, the next read comes at the frame's next show in
  Inspect, or in another tab at its next element interaction. Reason: decision
  15's C removes the keyboard path, for which a component selection read the
  map, and the retry follows the load moments.
  - Note of 2026-12-04: Cal's answer C of that day to item 139,
    [the item `host-hover-names-no-element-outside-inspect.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/host-hover-names-no-element-outside-inspect.md), adds
    a load moment: while a host listens to hover or click, the viewer reads
    the map of each frame that shows, in every tab. The section "Maps" of
    `docs/protocol/mokly-viewer-element-selection.md` states it, and the
    section "Reads" of `docs/protocol/mokly-element-map.md` states it too.
    Milestone 25 wrote it there.
- An instance that renders nothing has a component row at the place of its
  empty region on the page. The row holds no element row, only the rows of
  the regions inside it, as the section "Rows" of
  `docs/protocol/mokly-viewer-layers.md` says. Reason: the tree replaces the
  Components section, which listed such instances, and the count line counts
  them. Finding 8 of review round 2 of the Milestone 27 branch replaced "a
  component row with no children" on 2026-12-04, because a slot or a
  component inside such an instance keeps a row of its own.
- The separator of the Layers tree takes the keys of the catalogue's
  separator, turned to the vertical: Up and Down move it by 16px, Home and End
  move it to its bounds, and a double-click restores two fifths. Reason: the
  call of 2026-12-03 in "The Layers tree" takes the catalogue's resize as its
  model.
- A press or Enter on a slot row opens or closes it, and the pointer on it
  draws no canvas outline. Reason: a slot row selects nothing, as a folder row
  of the catalogue tree.
- At the default depth, a slot row that holds a component stands open.
  Reason: the paths down to the outermost components then stay open.
- The tree lists the frame that holds the selection, else the first frame that
  the canvas draws, in both layouts. Reason: a compact variant set draws its
  whole set until a selection picks a frame, so a rule for the picked frame
  left that state with no tree. Review finding 6 of the Milestone 17 branch
  replaced the call that the compact layout lists the picked frame.
- In Inspect, while Highlight components is on, an element selection focuses
  the highlight on the element's holding component when that component is
  nested. Reason: the selection takes the highlight's nested focus, and
  decision 16's B makes the holding component the component of an element.
- An Escape that ends the highlight returns focus to the switch in the Browse
  tab. In Inspect and Changes, where the switch does not show, focus stays
  where it is.
- When Inspect shows again, the frame that holds the kept selection becomes
  the active frame. Reason: a selection makes its frame active, and the built
  viewer does this.
- In Inspect, a mount without `inspect` keeps the default action of each press
  and click, so a click that follows a link opens it and selects nothing.
  Reason: decision 20's A keeps the rule without the state for such a mount.
- The frame's Inspect state: the method is `inspect?(on: boolean)`, and the
  version 6 request is `inspect` with `on`, which returns `ack`. Each mount
  starts with the state off, and a usage update, a highlight, a pick, and
  Escape keep it. A press or a click is unmodified when none of Meta, Ctrl,
  and Shift is held, as for a modified activation of the navigation contract.
  A stopped click sends no `navigation`, and the state stops no key, wheel,
  pinch, or touch scroll. Reason: decision 20's A, the canvas input rules, and
  decision 19's A.
- In an entry without an Inspect tab, a highlight label only draws, and the
  clicks over it reach the page. The pages call such an entry "an entry
  without an Inspect tab", because a use case such as the Example tour also
  shows Changes. Review findings 4 and 201 of the Milestone 17 branch set
  this wording. In Changes, while Highlight
  components is on, a click on an outlined region selects nothing and follows
  no link. Reason: decision 21's A, and the calls of 2026-12-02 and 2026-12-03
  in "Highlight components".
- The Highlight components switch is disabled while a compare mode other than
  Current shows, not while a comparison is chosen. Reason: the chosen compare
  mode shows only in Changes, so the Browse tab shows current frames.
- Decision 21's A is recorded once, in the selection contract, and the element
  selection page and the explorer link it. Reason: each fact lives in one
  place.
- Five pages split off for the 250-line cap: active catalogue visibility, the
  top bar rules, the frame's Inspect state, the explorer's inspection
  boundary, and its component page comparisons. Each split kept every heading
  that another page or a README links.
- Calls of the review fix round of the Milestone 17 branch:
  - "Clicks By Tab" holds the complete Inspect rule for each kind of activation.
    The Inspect state stops no modified or middle click, so the frame link rules
    of every tab apply to it. On a marked link it selects nothing, and the
    navigation contract sets where the destination opens. On another target it
    selects as a click does, because the click message carries no modifier.
    Reason: decision 20's A stops only unmodified primary presses and clicks.
  - The tab rules of "Clicks By Tab" hold in current frames. Comparison
    documents and a removed entry's earlier version stay read-only in every
    tab. Reason: the pane and removed preview contracts guard those documents.
  - The viewer's rule that turns the frame's Inspect state on in Inspect lives
    in "Clicks By Tab", and the frame page links it. Reason: the frame
    contract binds every host, and the tab rules have one home.
  - The navigation contract acts only on a `navigation` that a frame sends,
    and the section "Forwarded Activations" of
    `docs/protocol/mokly-frame-link-navigation.md` says which activations a
    frame forwards. Reason: a frame sends none for an activation that its
    frame mode, an element pick, or its Inspect state takes, so the contract
    names no tab. A routed link also loses its default action, so the frame
    page states both outcomes once.
  - The settle rule of a state call lives once, in the state channel section.
    Reason: a replaced call resolves with no request, so the Inspect page
    cannot promise that the frame applied its state.
  - The Changes contract defines once that a comparison shows while Changes is
    selected and its mode is not Current. Reason: Current is a compare mode,
    and the edit reset and the highlight switch use that one condition.
  - The Layers head states its lines once, in order: the usage line, then the
    element-details line when usage is ready. The separator's grip turns
    accent-coloured while hovered, focused, or dragged, as the catalogue's
    grip does. Reason: one ordered rule, and the catalogue separator as the
    model.
  - The sections "Portable And Comparison Output" and "Browse Presentation"
    of the navigation contract moved to `docs/protocol/mokly-navigation-presentation.md`
    for the 250-line cap, so that the navigation contract could take its new
    rule.
  - Fit is a picture on each screen whose selection, or whose highlight on
    Inspect, holds the canvas at 100%. Reason: no artboard shows those states
    at another zoom.
- Calls of the second review fix round of the Milestone 17 branch:
  - The Changes tab rules state once when Refresh shows: while a compared row
    holds a loaded comparison. The shell design names no Refresh. Reason: the
    Changes tab rules own each control of the tab, and the viewer hides
    Refresh before the first comparison loads and after every row failed.
  - The state channel section holds the case of a `canvasScroll` call while
    the mount has no listener, and the canvas input page links the channel
    for `postMessageAdapter` only. Reason: the settle rule of a state call
    lives once, in the state channel section.
  - The tag links section owns Fit on a tag state, with its Close picker row.
    The navigation table links that row, and the catalogue's transitions link
    the navigation table for each rule that the table holds. Reason: each
    fact lives in one place, and the copies drifted before.
  - In the selection contract, a frame without ready usage follows the click
    rules of the selected tab. Reason: in Inspect, the Inspect state needs no
    usage, so such a frame's links do not follow.
- After the merge of the primary branch at `630bd1b7f`, the section "Use
  Case" of the canvas stage page moved to
  `docs/protocol/mokly-shell-canvas-use-case.md` for the 250-line cap. The
  heading stays on the canvas stage page with a pointer, because
  `packages/viewer/src/shell/README.md` links it, and this milestone changes
  no README outside `docs/protocol`.

### Design calls of 2026-12-04

The orchestrator made this call on 2026-12-04. It settles a detail that Cal's
answers of 2026-12-04 leave open. The orchestrator of Milestone 26 made more
calls on the same day. They settle the places of the highlight labels and the
pending state of element details. They stand in the design section "Browse
and Inspect", in its parts "Highlight components" and "The Layers tree".

- The outline of a selected instance with copies follows option B of
  [`instance-copies-share-one-outline.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/instance-copies-share-one-outline.md), without the wire
  change of that option. On 2026-12-04 Cal chose option D of
  [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md). The selection keeps
  the chosen copy beside the instance key. The marked row, the opened path,
  the outlines, the scroll, and Escape use that copy. So the outline and the
  size tag use the boxes of the chosen copy's range. A selected copy shows no
  padding redline. The frame measures the box model of a whole key, and it
  gives none for a key with more than one range. Reason: Cal's answer D
  settles the outline, and the redline of a rare copy does not justify a new
  frame message. Milestone 27 states the rule, and Milestone 21 built it.

### Design calls of Milestone 27

The orchestrator of this plan made the first three calls on 2026-12-04, and
the protocol pages state them. Each settles a detail that Cal's answers of
2026-12-04 leave open. The briefs and the reports of the docs implementors are
in `.context/element-inspection/m27/`.

- Over a frame whose page the viewer keeps from input in Inspect, the wheel
  pans the canvas and a pinch zooms it, as over an inactive frame. A press or
  a click there changes nothing. This hold is Cal's answer B of 2026-12-04 to
  [the item `inspect-protection-during-replacement.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/inspect-protection-during-replacement.md). Reason: the
  page takes no input during the hold, so the rules of an inactive frame
  apply, and a press or a click over that frame does not clear or move the
  selection. Other rules still clear or move the selection during a hold.
  For example, a frame replacement clears a selected instance of that frame,
  under the section "Selected Instance" of
  `docs/protocol/mokly-viewer-selection-presentation.md`. Rejected: a press
  that also makes the frame active, and a canvas that takes no input over the
  frame. The section "Page Without Input" of
  `docs/protocol/mokly-shell-canvas-active-frame.md` states the rule, and
  Milestone 18 builds it with the hold.
- Before the frame's runtime check passes, a row of the Layers tree gives the
  first copy of an instance, as a component click in that state does. The
  chosen copy is Cal's answer D of 2026-12-04 to
  [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md). Reason: before the
  check passes, a frame can scroll to a later copy only through an element
  request, and it can make none. Rejected: the row's own copy with a scroll
  that waits for the check, and no row for a later copy while element details
  load. The section "Chosen Copy" of
  `docs/protocol/mokly-viewer-instance-copies.md` states the rule, the
  section "Pointer And Keys" of `docs/protocol/mokly-viewer-layers.md` links
  it, and Milestone 21 built it.
- A selection through a highlight label keeps the copy at whose box the label
  stands. The label's copy is the copy of the range whose box places the
  label. A copy that shows no box places no label, so this can be a later
  copy. Reason: the selection keeps the copy where the reader clicked, as a
  row and a canvas click do, and the rule still holds if the highlight draws
  one label for each copy. Rejected: always the first copy, as a route does.
  The section "Chosen Copy" of
  `docs/protocol/mokly-viewer-instance-copies.md` states the rule, and
  Milestone 21 built it.
  - Note of 2026-12-04: under Cal's answer B of that day to item 142,
    [`route-copy-differs-from-scrolled-range.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/route-copy-differs-from-scrolled-range.md), and the
    call on the copy of a route below, a route no longer takes the first copy
    always. It takes the first copy that shows a box after the selection,
    else the first copy, as the section "Chosen Copy" of
    `docs/protocol/mokly-viewer-instance-copies.md` says.

The orchestrator of Milestone 27 made the next six calls on 2026-12-04, and
the orchestrator of this plan accepted them on the same day. Each states a
consequence of a recorded rule. The protocol pages state the first five.

- Before the frame's runtime check passes, a click that would select an
  element selects nothing, and the selection stays, as on a frame without
  element details. The rule follows Cal's answer A of 2026-12-04 to
  [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md). Reason: the frame
  names no element before a passed check.
- A row and a click on a frame without element details take the first copy.
  Reason: Cal's answer D of 2026-12-04 to
  [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md) gives the first copy
  to "a frame without element details", and such a frame cannot scroll to a
  later copy.
- An Escape from an element gives the copy that holds the element. Reason: a
  canvas click gives the copy that holds the clicked element, and Escape uses
  the same relation.
- The hold of Cal's answer B of 2026-12-04 to
  [the item `inspect-protection-during-replacement.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/inspect-protection-during-replacement.md) applies to each
  mount, so it starts again at each replacement. Reason: the hold waits for
  the newest `inspect` call of the frame's mount, and a replacement gets a new
  mount.
- The decision of Cal's answer C of 2026-12-04 to
  [the item `nested-highlight-tags-overlap.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/nested-highlight-tags-overlap.md) stands once, in the
  label rule of `docs/protocol/mokly-component-workspace-design.md`. That rule
  also takes the 22px place of a label from the explorer contract. Reason:
  each fact lives in one place, and the explorer contract links the label
  rule.
- A row hover on a frame without element details outlines what a press of the
  row selects, the first copy, as a hover on the frame does. The pages add no
  words for it. Reason: a hover shows what the next click selects.

The orchestrator of Milestone 27 made one more call on 2026-12-04, under the
reason of the first call above. A swipe or a drag over a frame whose page the
hold keeps from input moves nothing. Reason: over a frame, both act on its
page, and that page takes no input during the hold. The section "Page
Without Input" of `docs/protocol/mokly-shell-canvas-active-frame.md` states it.

The orchestrator of this plan made two more calls on 2026-12-04, and the
protocol pages state them.

- A click gives the copy that holds the clicked element, else the first copy
  that lies directly in that element, else the first copy. A copy lies
  directly in an element when that element is its nearest enclosing
  element, by the parents of the map and, for a copy that holds no element,
  the place that the map of Milestone 25 records for it. The hover outline
  shows the copy that a click there would give. A row of a later copy that
  holds no element scrolls to the element beside its recorded place, else
  to the parent element of that place. No frame message changes. This is
  option D of [`text-only-copies-lack-a-target.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/text-only-copies-lack-a-target.md). Reason:
  it names the exact copy where the data can, keeps the row rule of Cal's
  answer D of 2026-12-04 to
  [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md), and keeps the
  version 6 messages. Rejected: the first copy for every such click, with a
  row that leaves the page still (A) or scrolls near the copy (B), a hit
  range in the frame's click event with a scroll to a range (C), a row that
  gives the first copy (E), and events that carry only the boxes of the hit
  range (F). C and F change the version 6 messages. The section "Chosen
  Copy" of `docs/protocol/mokly-viewer-instance-copies.md` states the rule.
  Milestone 21 built the rule of each copy in the viewer: `clickCopy` in
  `packages/viewer/src/shell/canvas_click_copy.ts`, which the canvas click
  reads, and `scrollToCopy` in `packages/viewer/src/shell/copy_scroll.ts`.
- On a variant set, a cleared instance leaves its frame selected. A frame
  replacement and an instance that leaves its frame's ready usage both clear
  the instance. This is option A of
  `plans/follow-ups/variant-set-replacement-keeps-frame-selected.md`, which
  this branch deleted on 2026-12-04, because the pages now state its rule.
  Reason: the pages must match the tested product, and no answer asks for
  another rule. The reducer of the canvas selection keeps the frame, so
  Props keeps editing the frame's variant after a prop edit, and its test
  checks the case of a replacement. Rejected: a clear of the frame too, so
  that Props closes after each prop edit (B), and an instance that stays
  selected when the new document's usage holds its key, which guesses an
  instance across documents (C). The section "Selected Instance" of
  `docs/protocol/mokly-viewer-selection-presentation.md` states the rule,
  and the section "Selection, Events And Imperative Use" of
  `docs/protocol/mokly-viewer-selection.md` links it from its rule on a
  frame replacement. The product already follows the rule, so no milestone
  builds it.

The orchestrator of Milestone 27 made another call on 2026-12-04. It details
the first of the two calls above, call 2 of the orchestrator of this plan. A
row of a later copy that holds no element scrolls to "the element beside its
recorded place". The pages keep "beside", and Milestone 21 chooses the side
and tests it. Reason: either side brings the copy's text into view, so a page
rule adds words with no visible gain. Rejected: a page rule that takes the
element after the place first, and one that takes the element before it
first.

Note of 2026-12-08: Milestone 21 chose the numbered child after the recorded
place first, else the child before it, and tested it. The call on the side of
"beside" in [Design calls of Milestone 21](#design-calls-of-milestone-21)
gives the order and the reason.

The orchestrator of Milestone 27 made two more calls on 2026-12-04. Each
settles a detail of an answer of Cal of that day, and the protocol pages state
both.

- The copy of a route and of a host call, under Cal's answer B of 2026-12-04
  to [`route-copy-differs-from-scrolled-range.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/route-copy-differs-from-scrolled-range.md). A route
  selects its instance with no scroll of the frame's page, as today. Its
  chosen copy is the first copy whose range shows a box in the frame's first
  list of instance boundaries after the selection, else the first copy. Until
  that list comes, the chosen copy is the first copy. The host call of Cal's
  answer is `scrollToInstance`, the call that scrolls the frame's page to an
  instance key. When it names the selected instance, the chosen copy becomes
  the copy that its scroll brings into view: the first copy whose range shows
  a box in the frame's first list of instance boundaries after the scroll,
  else the first copy. Until that list comes, the chosen copy stays. A call
  that names another instance leaves the selection as it is. Reason: Cal
  chose B because it keeps the scroll of today, and today a route does not
  scroll. His rule still puts the outline on a copy that the page shows, with
  no new scroll and no new frame message. Rejected: a route that first
  scrolls the frame's page to the key, because no decision adds that scroll,
  and a rule for a route only, with no effect of `scrollToInstance`, because
  Cal's answer names a host call too. The section "Chosen Copy" of
  `docs/protocol/mokly-viewer-instance-copies.md` states the rule, and
  Milestone 21 built it.
- The pan of Cal's answer C of 2026-12-04 to
  [the item `phone-selection-under-open-sheet.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/phone-selection-under-open-sheet.md) covers the open
  panel sheet in the Browse tab and in Inspect. Reason: the orchestrator of
  this plan relayed Cal's answer as "the open sheet", and the item's option C
  also changes "the other phone artboards whose open sheet covers selection
  marks", which include `design/canvas/browse/variant` of the Browse tab.
  Rejected: the Inspect sheet only. The section "Compact Layout" of
  `docs/protocol/mokly-shell-device-chrome.md` states the rule. Milestone 30
  draws it, and Milestones 18 and 19 build it.

The orchestrator of this plan made one more call on 2026-12-04. Milestone 25
adds to the section "Reads" of `docs/protocol/mokly-element-map.md` the one
definition of "the frame's map", which every rule uses, with the preview path
of Cal's answer E to item 137 and the read moment of his answer C to item 139.
The pages of Milestone 27 link "Reads" for the frame's map and restate no
definition of it. Reason: one definition in one place keeps every rule in
step, and Milestone 25 owns that page and changes it now in another
workspace. The orchestrator of this plan asked the orchestrator of Milestone
25 on the same day to add both.

Six pages split off for the 250-line cap. Each page that they continue keeps
each heading that another file links, with a pointer to the new page.

- `docs/protocol/mokly-component-control-requests.md` took the section
  "Request And Lifecycle Rules" of `docs/protocol/mokly-component-controls.md`.
- `docs/protocol/mokly-viewer-element-host-features.md` took the section "Host
  Features" of `docs/protocol/mokly-viewer-element-selection.md`.
- `docs/protocol/mokly-component-inspector-mockups.md` took the section
  "Navigation And Metadata" and the artboard list of the section "Design
  Mockups" of `docs/protocol/mokly-component-inspector-design.md`.
- `docs/protocol/mokly-viewer-selection-presentation.md` took the sections
  "Selected Instance", "Selected Frame", "Tags At A Small Zoom", "Sizes", and
  "Compact Layout" of `docs/protocol/mokly-viewer-selection-canvas.md`.
- `docs/protocol/mokly-viewer-layers-layout.md` took the sections "Place And
  Size" and "Indent And Width" of `docs/protocol/mokly-viewer-layers.md`,
  which keeps the heading "Place And Size" with a pointer to both.
- `docs/protocol/mokly-viewer-instance-copies.md` took the section "Instance
  Copies" of `docs/protocol/mokly-viewer-selection-canvas.md`, which keeps the
  heading with a pointer.

### Design calls of Milestone 28

The orchestrator of Milestone 28 made these calls on 2026-12-04. Each settles
a detail that Cal's answers of 2026-12-04 to items 114, 119, and 120 leave
open. Those answers approved the new build error and the new rejection.
`docs/protocol/mokly-paths.md`, section "Diagnostics", states the failure.

- The failure has a new diagnostic code, `invalid-source-path`, inside a
  `build-invalid` failure. Rejected: `config-invalid`, because the fix is a
  rename, and its terminal hint is "Fix the reported configuration value and
  retry." Reason: the `build-invalid` hint is "Fix the reported catalogue
  source and retry." The new code also matches the code table of the paths
  page and the file-name diagnostic `invalid-segment`.
- The exact text of each issue is
  `<location>: the path has a backslash or a colon; rename the file or its directory`.
  `<location>` is the repository path of the file, with no export suffix and
  no line or column. Reason: only a backslash or a colon can reach the check
  from a file or directory name on Linux or macOS.
- The check covers every file that a root matches, also a file that a folder
  record excludes. Reason: option A of item 114, which Cal chose, checks each
  authored file. The text of option B of item 120, which Cal read, says that
  option A of item 114 fails an excluded file too. Folder records are not
  checked, because no published file carries their path.
- One failure lists every such file, with one issue for each, in the UTF-16
  order of the repository path. Rejected: a stop at the first file, because a
  `build-invalid` failure lists every root-cause issue.
- No guide table changes. Reason: no guide under `docs/guides` lists build
  diagnostics by code. The CLI guide lists only the categories, and
  `build-invalid` already covers the new failure.
- The orchestrator of the parent workspace W-440 decided on 2026-12-04 to
  delete `plans/follow-ups/builds-write-source-paths-readers-reject.md` in this
  branch. That item had the outcome `fix after merge` by an agent's call, not
  by an answer of Cal. Its problem was the source locations of element maps
  and usage records that the readers reject. Reason: the discovery check of
  item 114 removes that problem for every writer of today. The Rust session
  of this milestone confirmed the claim:
  - The colon build test uses the case of that item, the HTML screen
    `report:2026.screen.html` with the declared path `demo`. It now fails at
    discovery.
  - Build, Serve, publish, and the base side of a comparison run discovery
    before the steps that write element maps and usage records. A discovery
    failure stops them before those steps.
  - Element maps and HTML usage records take their sources only from
    discovered HTML files. JavaScript usage records take their invocation
    sources from the sidecar, which rejects a backslash, a colon, and a NUL.
- The orchestrator of the parent workspace W-440 also decided three findings
  of the docs work of this milestone on 2026-12-04:
  - The section "Plain Compatibility" of
    `docs/protocol/mokly-terminal-errors.md` names `invalid-source-path`
    beside the five entry-module codes, whose exact messages hold their
    location after the inner code tag. Reason: the CLI prints the location of
    `invalid-source-path` in that place, and the page must match the output.
  - `plans/follow-ups/backslash-conversions-split-file-names.md` records the
    other conversions of `\` to `/`, with option C of item 120, one shared
    helper, as `fix after merge`. Reason: Cal's answer A of 2026-12-04 to
    item 120 covered `relative` only, so the class keeps a record.
  - `plans/follow-ups/catalogue-diagnostics-print-location-twice.md` records,
    for a separate branch, the catalogue codes whose plain error lines print
    their location twice. Reason: the problem is older than this change and
    lies outside this milestone, and each fix changes a rule of a protocol
    page, so it waits for Cal.
- On 2026-12-04 the orchestrator of the parent workspace W-440 chose that
  Milestone 29 builds the Windows base fix of finding 1 of the first review
  round, and that pull request #712 does not wait for it. Reason: the fix
  changes a shared trait in 15 implementers outside Milestone 28, so it gets
  its own branch. It still lands before this plan's branch merges into `main`,
  as the fix rule says for a High finding.
- On 2026-12-04 the orchestrator of the parent workspace W-440 answered three
  items of the second review round:
  - A of item 9: this branch adds status lines to
    `docs/protocol/mokly-git.md`, `docs/protocol/mokly-terminal-errors.md`,
    and `docs/protocol/mokly-comparison.md`, and widens the status line of
    `docs/protocol/mokly-root-discovery.md`. Reason: each page states a
    behaviour that Milestone 29 or
    `plans/follow-ups/serve-hides-base-diagnostics.md` builds later, and the
    `documentation` skill asks for a status line on such a page. The status
    line of `docs/protocol/mokly-paths.md` comes from the final call on
    finding 7 of that round.
  - A of item 10: the source path rule of `docs/protocol/mokly-instances.md`,
    section "Optional Invocation Source", names the colon next to the
    backslash. Reason: every code copy of the rule rejects every colon, and
    the paths page says that a colon breaks the rule.
  - A of item 11: the rule that a moved finding gets the status line of each
    page that states its behaviour is recorded only, in
    `plans/follow-ups/moved-findings-leave-pages-without-status-lines.md`.
    Nothing is built in `Firna-AI/skills`. Reason: the rule changes the
    shared skills of every repository that uses them, and a branch of this
    repository does not change that repository.

### Design calls of Milestone 29

The orchestrator of the Milestone 29 workspace made these calls on
2026-12-04, unless a call names another source. Each settles a detail of
option C, the Windows base fix that Milestone 29 builds, or of the follow-up
items that the decisions of the milestone touch.

- On 2026-12-04 the orchestrator of the parent workspace W-440 decided that
  the new `SourceTree` method is required, with no default body. Reason:
  `SourceTree` is an internal trait of this workspace, and every implementer
  lives here. A required method makes the compiler name each implementer
  that lacks it. That is a compile-time contract of the code, not a build
  error, rejection, or gate of the product, which the always-on rules
  reserve for Cal. So no test checks that each wrapper forwards the method.
- On 2026-12-04 the orchestrator of the parent workspace W-440 extended that
  decision. Each compile-time check of internal code that no product input
  can reach is a contract of the code. It is not a build error, rejection,
  gate, or stricter validation of the product. The call covers required trait
  methods, exhaustive destructures, exhaustive matches, and derived traits. A
  lint and a test for the class still need Cal, as the outcome rules say.
  Reason: the compiler enforces such a check on internal code, and no input
  of a Mokly user meets it. The branch `calummoore/json-data-views-mm0d`,
  after the merge of Milestone 29, applies the call to two items:
  - `plans/follow-ups/kept-view-charge-misses-new-fields.md` no longer waits
    for Cal. Its options B and D need no answer, so a later branch applies
    its recommended option D.
  - `plans/follow-ups/contract-violation-table-test.md` still waits for Cal,
    because its options A and D add a test for the class. Its recommendation
    changes from A to D, because the exhaustive `match` of D is no longer a
    rejection.
- The method is `SourceTree::non_native_paths`. It lists the regular files
  below a directory that `children` leaves out, because the host cannot hold
  their names as native paths. Each path is relative to the directory, in
  its Git spelling. Reason: discovery checks only regular files, and a
  symbolic link entry of a Git tree never matches. A relative path needs no
  change in a wrapper that maps a path to another tree.
- `GitTree::children` leaves out each child whose name the host cannot hold
  as one native path component. On Windows, these are the names with a `\`
  or a drive prefix. One public function of `mokly-source-interface`,
  `tree::is_native_name`, decides it for `GitTree` and for discovery. Reason:
  the walk joins each child name into a native path. A `\` then becomes a
  separator, and a drive prefix fails the whole base with `config-invalid`.
- `SideTree` and `LeasedTree` answer the method from the inner tree that
  answers `children`. Reason: the method lists what `children` leaves out.
- Discovery matches a listed path against the regular expression of each
  root glob, on the bytes of its Git name. Reason: globset changes each `\`
  to `/` on Windows, and no public API of globset stops that. Rejected: a
  match of each part of the Git name on its own, and a substitute character
  for `\`, because both differ from the Linux result for a class range that
  holds `\`, such as `[A-z]`.
- Design call (2026-12-09), the W-440 orchestrator, after the round 5 review
  of the branch: the dependency record of the `dependencies` skill for the
  direct dependency `regex-automata` of `crates/mokly-catalogue/Cargo.toml`,
  which the match of the call above uses.
  - **Dependency:** `regex-automata` 0.4.18, a crate. It is a new direct
    dependency of `mokly-catalogue`, with no default features and the
    features `std`, `perf`, `syntax`, `meta`, `nfa`, and `hybrid`.
  - **Need:** `git_matchers` in
    `crates/mokly-catalogue/src/discovery_non_native.rs` compiles the regular
    expression of each root glob with the same calls as the matcher of
    globset. Discovery then matches each listed path on the bytes of its Git
    name. Globset itself changes each `\` to `/` on Windows, also for a
    candidate from bytes, and no public API of globset stops that. The
    standard library has no regular expression engine. Own code for one is a
    large job that is hard to get right, and it must keep the glob dialect of
    globset.
  - **Candidates:** `regex` 1.x, which `crates/mkc-api/Cargo.toml` already
    names. `regex::bytes::RegexBuilder` with `dot_matches_new_line(true)`,
    `size_limit(10 << 20)`, and `dfa_size_limit(10 << 20)` gives the same
    match, with a 1.x API. The README of `regex-automata` calls that crate
    "an experiment". It lost, because the match then rests on a mapping of
    builder settings, not on the same calls as globset, and the build gains
    nothing either way. Globset alone, with a substitute character for `\`
    or a match of each part of the name. It lost, because both differ from
    the Linux result for a class range that holds `\`, such as `[A-z]`.
    `docs/protocol/mokly-paths.md` and
    `docs/protocol/mokly-root-discovery.md` require the same globs and the
    same result for both trees.
  - **Signals:** checked on crates.io on 2026-12-09. The latest release is
    0.4.19, of 2026-11-18. 0.4.18 is of 2026-08-04. The Rust project owns
    the crate, in `rust-lang/regex`. It has about 1.65 billion downloads,
    and about 422 million in the last 90 days. The RustSec advisory database
    has no advisory for it. The Rust audit of CI,
    `scripts/verification/rust-audit.mjs`, checks the lockfile.
  - **Brings:** none. `globset` 0.4.20, a direct dependency of
    `mokly-catalogue` on `main`, already builds `regex-automata` 0.4.18 with
    the same six features and no default features. `regex` and
    `fancy-regex`, through `jsonschema`, build it too. So no build gains a
    package or a feature.
  - **Artifact needs:** none. The crate has no native code.
  - **Licence:** MIT OR Apache-2.0. The binaries already hold the crate
    through globset, so the notices do not change.
    `plans/follow-ups/native-binary-notices-hand-kept.md` covers the notices
    of the crates of the binary.
  - **Consumers inherit:** none, because `mokly-catalogue` does not publish.
    When globset moves to another 0.x series of `regex-automata`, this line
    must move with it. Otherwise the build holds two copies.
- Discovery counts a matched listed path as a file that no folder record
  excludes, for the empty-root check. It reads no folder record in a
  directory whose name the host cannot hold. It adds no pruned directory
  below such a directory to the list of directories that it did not search.
  Reason: these differences need the shared walk of the wider fix B of the
  review finding, which reaches both source adapters and every caller of the
  walk, and the final call of that review defers B until after the merge.
  The effect on Windows, corrected after round 1 of the review of #720:
  - A base with a matched listed path fails on every platform, because each
    listed path breaks the path rule.
  - A base whose only problem is a folder record below such a directory
    passes. Linux and macOS fail it: with `invalid-folder` for a malformed
    record, and with `invalid-segment` for a well-formed one, because the
    name of the directory is not a valid path segment.
  - A configured root or `main.*` stories directory whose Git name has a
    part with a drive prefix, such as the root `specs/c:archive`, fails the
    base with `config-invalid` before discovery runs. Linux and macOS report
    `invalid-source-path` for each matched file below it.
  - A Storybook folder with a colon in a part never works on Windows, also
    after B, because the base extraction skips the names that Windows
    cannot store, and the sidecar reads `main.*` from the extraction. That
    cause predates this milestone, so
    `plans/follow-ups/windows-base-skips-storybook-main-below-colon.md`
    records it as a problem outside the scope, and the status lines do not
    promise the Linux result for such a folder.

  `plans/follow-ups/windows-base-names-bypass-the-walk.md` records these
  differences and B. Each protocol page that states the behaviour has a
  status line that names them and links that item.

- The Windows CLI test is a module of the `changes_build_tests` test binary.
  Reason: `changes_build_tests.rs` would pass 300 lines, and a new test
  binary adds link time on every CI platform.
- The memory tree fixture uses root globs that fail when a `\` turns into a
  separator, and a root whose only matches are listed paths. Reason: the
  default glob `**/*.screen.html` matches both spellings, so it would hide
  the Windows defect.
- The source-tree mock setup of `crates/mokly-html/src/_tests_/support.rs`
  moves to a sibling test module. Reason: the new mock clause brings the file
  to 303 lines, and the Rust file length lint has no override. The branch of
  Milestone 25 does not edit that helper.
- [`plans/follow-ups/stream-forwarders-untested.md`](https://github.com/mokly-ai/mokly/blob/49416ef4873c5648458dbefff2734fd3fad049a7/plans/follow-ups/stream-forwarders-untested.md) and
  `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md` stay two
  items, after the W-440 decision above gave both the same fix. Reason: the
  brief of this milestone asks to correct their facts, and a merge
  restructures items of the performance work, which this milestone does not
  own. Their **Related** lines say that the branch that applies the fix
  closes both. The final report of this milestone names the merge for the
  W-440 orchestrator.
- On 2026-12-04 the orchestrator of the parent workspace W-440 replaced the
  call above. The branch `calummoore/json-data-views-mm0d`, after the merge
  of Milestone 29, merges the stream item into
  `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`, with each
  of its facts, locations, and **Related** lines, and deletes the stream item.
  Reason: both items now recommend the same fix, the removal of the default
  bodies of the scheduler methods of `RenderGeneration` and `RenderWorkers`.
  The scheduler item stays, because it also covers `kept_stylesheet`.
- Applying on Windows a rule that Linux and macOS already apply is not a new
  rejection. So the shared walk, option B of
  `plans/follow-ups/windows-base-names-bypass-the-walk.md`, and its option
  G, which reports a folder record below such a directory on Windows, need
  no answer of Cal. Reason: `docs/protocol/mokly-root-discovery.md`
  requires the same root rules and diagnostics for both trees, and both
  options give Windows the failure that Linux and macOS give today.
  Rejected: treating G alone as a new rejection, which the check of the
  folder-record finding of round 1 proposed, because B gives Windows the
  same failure, and the two options must follow one rule.

### Design calls of Milestone 20

The orchestrator of Milestone 20 made these calls on 2026-12-04, and the
orchestrator of the parent workspace W-440 accepted both on the same day.
Each settles a detail inside an answer of Cal. The briefs and the reports of
the implementors are in `.context/element-inspection/m20/`.

- The Inspect state of a same-origin mount belongs to the mount. So each
  shared runtime that the mount starts takes the mount's state: the runtime
  of a usage update, and the runtime of a new authenticated document of the
  same resource. Reason: the frame Inspect state page says that each mount
  starts with the state off and that only disposal ends it, and that a usage
  update keeps it. The viewer hears nothing when a same-origin mount adopts a
  new document of its resource. Rejected: a runtime that starts again with the
  state off, because the viewer would then count on a state that the page no
  longer has, and the page's links would follow in Inspect.
- Under Cal's answer D of 2026-12-04 to item 121, a newer call of a usage
  update that takes over the place of a waiting call of an earlier usage
  update also waits for the call before it in its own update. The kept call
  keeps its place in the queue. So each usage update sends its stop, its
  highlight, and its subscription in that order, also when a later update
  replaces the waiting calls of an earlier one. Reason: answer D approved both
  rules of the section "State Channel" of
  `docs/protocol/mokly-frame-adapter-cross-origin.md`, the order of a usage
  update and the takeover of a replaced call's place. With one group link for
  each waiting call, two overlapping updates broke the first rule. A second
  link keeps both rules, and it changes no page and no probe byte. Rejected: a
  page sentence that limits the order to one update at a time, because it
  narrows the order that Cal approved, and a call of a later update that keeps
  its own place, because it breaks the takeover rule.
- The fix of a finding of review round 1 added the rule that a page of an
  earlier release keeps the probe rules of its release, with the listeners of
  version 5 and 4 probes. The wire page `docs/protocol/mokly-frame-probe-wire.md`
  then passed the 250-line cap, so its section "Earlier Probes" moved to the
  new page `docs/protocol/mokly-frame-probe-wire-earlier.md`. The heading stays
  on the wire page with a pointer, so each link to it stays. Reason: the
  `documentation` skill splits a page that passes the cap, and the earlier
  splits of this plan kept each linked heading. Rejected: a reviewed cap above
  250 lines, and a rule without the version facts that hosts meet now.

### Design calls of Milestone 7

The orchestrator of the Milestone 7 workspace made these calls on the date
that each call gives. A call that came from a session of the milestone names
that session. The call from the docs implementor is that session's own
call, which the orchestrator can reverse. Each other call settles an edge
case inside a recorded decision or answer, as the section "Process from
2026-12-05" says. The briefs and the reports of the implementors are in
`.context/element-inspection/m7/`.

- On 2026-12-04: the hover outline of a host's element pick, which the
  section "Element Pick" of
  `docs/protocol/mokly-viewer-element-host-features.md` states, is a visible
  part. Milestone 8 draws it with the hover outline of the canvas, and a TODO
  of Milestone 8 says so. Reason: Milestone 7 builds no visible UI, and
  Milestone 8 builds the same outline for the canvas. Rejected: the outline in
  Milestone 7, and no outline, which the page rules out.
- On 2026-12-04: the end-to-end test of item 139 runs in the Changes tab with
  the Current compare mode. Reason: the Browse tab comes with Milestone 18,
  the rule covers every tab, and Changes with Current is the only tab outside
  Inspect that shows current frames now. Rejected: a test that waits for
  Milestone 18.
- On 2026-12-04, from the map reader session: a 404 or a 410 is a kept answer
  only when its final URL is the map's URL. A redirected 404 or 410 is a
  failed read, which reads again at the next moment. Reason: the section
  "Reads" of `docs/protocol/mokly-element-map.md` accepts an answer only at
  the map's URL, and a redirect can come from a proxy, not from the map's
  route. Rejected: a kept 404 or 410 at any final URL.
- On 2026-12-04, from the map load session: one runtime check runs at a time
  for each frame. The `geometry` events that come during a check ask for one
  more check after it settles. Reason: the answers to items 130 and 140 need
  a check after the last `geometry` event, and a request that overlaps a
  running check adds no result. Rejected: one request for each event.
- On 2026-12-04, from the map load session: the viewer keeps a preview's map
  while a mounted frame holds its render. It keeps a 404, a 410, or an invalid
  map of a render until the source changes. Reason: "Reads" keeps a preview's
  map for that preview, and a kept answer does not change for one render.
  Rejected: every preview map until the source changes, which holds the
  memory of old renders.
- On 2026-12-04, from the map load session: a region table that does not
  match a frame's usage makes the map unavailable for that frame's usage
  revision only. That frame uses no part of the map, so for it the map is
  invalid as a whole, as the section "Rules" of
  `docs/protocol/mokly-element-map-validity.md` says. The call decides only
  which frames lose the map: other frames whose usage matches keep the
  shared map. Reason: the validity page checks the region table against
  each frame's usage. Rejected: an invalid map for every frame of the
  document key.
- On 2026-12-04: the element state of a frame is idle until a read moment
  comes. The pending state starts when the frame first shows in Inspect, also
  while its mount loads. Reason: the section "Head" of
  `docs/protocol/mokly-viewer-layers.md` starts the pending state at the
  first show in Inspect, and a frame that no moment read is not a frame
  without element details. Rejected: the unavailable state before a read,
  which would show the unavailable line.
- On 2026-12-04, from the map load session: a frame "shows in Inspect" when
  the right panel shows the Inspect tab and the canvas draws the frame.
  Reason: a route can show Inspect while the store keeps Changes as the
  stored tab. Rejected: the stored tab.
- On 2026-12-05, from the host features session: during an element pick, an
  element or instance request that rejects with `unavailable`, with `limit` on
  usage past its bounds, or with the `invalid-boundary` of an instance request
  is a usage or marker error. It ends the pick once with `error` and one
  `frame` error. The `invalid-boundary` of an element request ends the pick
  with `error` only when an instance list of the frame confirms the marker
  error. Otherwise the runtime check decides, with `evidence`. Reason: the
  frame ends its pick at such an error, and an element request gives the same
  code for a page that no longer matches its check. Rejected: `error` at each
  `invalid-boundary`, which gives `error`, not `evidence`, for a changed page.
- On 2026-12-05, from the host features session: `startPick("element")`
  starts the pick on each Current frame with element details, and a frame
  without them offers no element. When no frame offers one, the call rejects
  with `invalid-boundary` after a failed check, else with `unavailable`, and
  no pick-end event fires. Reason: an instance pick rejects with
  `unavailable` when no frame can pick, and only an activated pick emits an
  end event. Rejected: an active pick with nothing to pick.
- On 2026-12-05: Cal's answer A of 2026-12-05 to item 147,
  [the item `page-change-outside-inspect-skips-check.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/page-change-outside-inspect-skips-check.md),
  is built this way. Each `geometry` event that comes while no check is due,
  outside Inspect and outside an element pick, sets a flag on the frame. A
  check of any moment clears the flag. When the frame shows in Inspect again,
  and before an element pick starts on the frame, a set flag runs one check.
  That check starts no pending state. A failed check makes the frame
  unavailable, so the pick offers no element there. Without a `geometry` event
  after the last check, neither moment sends a check request. Reason: Cal's
  answer A. Rejected: the other options of the item, which were a check at
  each switch to Inspect and at each pick start, no check until the next
  `geometry` event in Inspect or during a pick, and a check after each
  `geometry` event in every tab.
- On 2026-12-05: the label rules of
  [the item `highlight-label-clamp-has-no-rule.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/highlight-label-clamp-has-no-rule.md) and
  `plans/follow-ups/highlight-label-drops-off-stage-copy.md` also cover the
  labels of an element highlight. The labels of `highlightElements` use the
  same placement function as the instance labels, `placeLabel` in
  `packages/viewer/src/shell/highlight_label_places.ts`, through the label
  step of `packages/viewer/src/viewer/inspection_labels.ts`, and both items
  say so. Reason: element labels look like instance labels and share one
  function, so one rule keeps them the same. Rejected: element labels
  outside the scope of both items.
  Note of 2026-12-09: Milestone 19 moved the instance labels to `placeLabel`
  and left the element labels on `inspectionLabelPosition`. The fix of
  finding 601 of review round 5, in commit `7386e7645`, moved the element
  labels to the same label step and deleted `inspectionLabelPosition`, so
  this call holds again with the new function name.
- On 2026-12-05, from the docs implementor: Cal's decision paragraph on item
  147 stands in the section "Element Pick" of
  `docs/protocol/mokly-viewer-element-host-features.md`, beside the pick part
  of the rule and Cal's decision on item 140. The section "Maps" of
  `docs/protocol/mokly-viewer-element-selection.md` states the whole rule and
  links that section. Reason: the decision paragraph would bring the element
  selection page past the 250-line cap, and the repository rules forbid
  compacting text to stay under a limit. Rejected: a split of the element
  selection page, which moves content of the section "Maps" that many pages,
  items, and TODOs name; and a reviewed cap above 250 lines.
- On 2026-12-05, from finding 1 of review round 1 of pull request #732: the
  viewer keeps a 404 or a 410 answer at the map's URL, for a saved view and
  for a control preview, and an invalid map. The section "Reads" of
  `docs/protocol/mokly-element-map.md` states it with a decision line, and the
  code already keeps every 410 at the map's URL. Reason: a 410 is at least as
  final as a 404, which the viewer already keeps, so one kept rule fits HTTP.
  Rejected: a read again after a saved map's 410, which the page stated
  before and the options of the finding built; and a Serve 404 at the map's
  path of an expired preview, with only a 404 and an invalid map kept.
- On 2026-12-05, from finding 43 of review round 1 of pull request #732: a
  split. The direct fix comes now: an element marker is `unavailable` while
  its frame runs the map read or the first runtime check, as the section
  "Markers, Highlights, And Scroll" of
  `docs/protocol/mokly-viewer-element-host-features.md` says. A retargeted
  marker then keeps its old position for one boundary read at most, as an
  instance marker does, and an unchanged marker no longer stays at its old
  position while another marker waits for its map read and first check. The
  wider fix comes after the merge,
  in `plans/follow-ups/pending-marker-keeps-old-target-placement.md`: a
  pending marker keeps its earlier placement only when that placement was
  measured for its current target, and the layer checks the target at
  render. Reason: the wider fix changes
  `packages/viewer/src/shell/marker_store.ts` and
  `packages/viewer/src/shell/marker_layer.tsx`, outside the diff of this
  milestone, and it changes the one-boundary-read hold that instance markers
  have on the base. Rejected: the whole wider fix now, for that reason; and
  the review's option B alone, a target stored with each placement, which
  leaves an unchanged marker at its old position while another marker
  waits.
- On 2026-12-06, after the merge of Milestone 31: when a later load ends the
  shell session of a frame of an active element pick, under the section
  "Later Loads" of `docs/protocol/mokly-frame-mount-lifecycle.md`, the pick
  ends exactly once with `reason: "navigation"`. Reason: the load replaces
  the document of that frame, and the section "Selection, Events And
  Imperative Use" of `docs/protocol/mokly-viewer-selection.md` ends a pick
  with `navigation` at an actual frame replacement. Rejected: `evidence`,
  because the page did not change under a passed check but left; `error`,
  because the shell does not count a load-ended mount as a failed frame and
  reports no error; and a pick that goes on on its other frames, because the
  host would not learn that a frame left its pick.

### Design calls of Milestone 31

The orchestrator of the Milestone 31 workspace made the first eleven calls on
2026-12-05, the tenth after review round 1 and the eleventh after review round
2 of pull request #731. Each settles a detail inside one of Cal's answers of
2026-12-05. Under answer A to item 135, catalogue preparation checks the
source path of each JavaScript definition with the source path rule, and Cal
approved the new build error. Under answer C to item 149, a same-origin mount
ends when a completed load leaves its assigned resource, and Cal approved the
change of the tested later-load step on `main`. The briefs and the reports of
the implementors are in `.context/element-inspection/m31/`.

- One builder makes the `invalid-source-path` issue of the discovery check and
  of the definitions check. The text, the code, and the location shape stay
  those of the discovery check: the repository path alone, with no export,
  line, or column. Reason: answer A asks for the one builder of that issue.
- The check covers the source path of each definition that the sidecar
  describes, which the index publishes as the entry `sourcePath`. It does not
  cover the other modules that the sidecar describes. Reason: Cal did not
  choose option B, which covers every described module.
- A definition whose defining module breaks the rule gets that issue only,
  not the issues "definition is not exported by a resolved entry module" and
  "definition source is not inventoried". One build failure lists one issue
  for each distinct defining module, in the UTF-16 order of the repository
  path, after the issues of the definitions and before the
  `unknown-link-definition` issues of their links. Reason: one clear issue for
  each file, in the order of the discovery check.
- The check of the described modules keeps its rules. A defining module whose
  name holds a backslash already failed the build with `config-invalid` and
  the text `invalid inventoried source {path}`. It keeps that issue, and it
  gets `invalid-source-path` in place of the `invalid-metadata` issue. Reason:
  Cal did not choose option B, and the backslash case already failed.
- The end applies to each settled same-origin mount. After the mount accepted
  a document, a completed load whose document is not the assigned resource
  ends the mount, also while the frame's `src` still names the assignment. A
  completed load of the assigned resource keeps the mount, and the runtime of
  the new document takes the mount's Inspect state, as the first design call
  of Milestone 20 says. Before the mount settles, nothing changes. Reason:
  answer C, with the one condition that item 149 named.
- The ended mount sends no event. Each later call rejects with `disposed`.
  Reason: Cal did not choose option D, a new event for the host.
- The viewer mounts a frame again at a later load of that frame only when a
  built-in adapter made the session's mount, that mount has ended, so that no
  built-in mount owns the frame at that load, and the frame's same-origin
  document is its assigned resource, such as when the reader goes back. It
  mounts nothing at a load of another resource, nothing at a load of a
  document that it cannot read, such as a page on a separate origin, and
  nothing for a frame of a custom adapter. Reason: answer C asks for a fresh
  mount after the reader goes back. Rejected: a fresh mount at each later
  load, because the fresh mount navigates the frame back to its resource and
  undoes the reader's native navigation. Rejected: a fresh mount when a later
  call rejects with `disposed`, for the same reason, and because the viewer
  makes no call while nothing changes. Rejected: a fresh mount of a custom
  adapter's frame, because the viewer cannot tell whether a custom mount
  ended, and a custom mount that resolves before the load of its own
  navigation would mount again without end.
- The frame status of the viewer stays `ready` when a load ends the mount.
  Reason: the page stays visible and usable in Browse, and no event arrives.
- For the hold that Milestone 18 builds: a frame whose mount a load ended has
  no ready mount. The viewer learns of such an end at that load, because no
  built-in mount owns the frame any more. It ends its session of the frame
  there, as the next call says, so the hold finds no ready mount. So under the
  hold rule of the section "Clicks By Tab" of
  `docs/protocol/mokly-viewer-selection-canvas.md`, its page takes no input in
  Inspect until a fresh mount applies the Inspect state. Reason: the hold keeps a page from input until the frame's mount is
  ready and its newest `inspect` call has applied the state, and the page that
  such a load brings has no state. Rejected: option F of item 149, a hold that
  starts again at each load with a new `inspect` call, and option D, a new
  event, which Cal did not choose.
- After finding 1 of review round 1: at a later load that ends the session's
  built-in mount, the viewer ends its shell session of the frame as its own
  disposal does. Its readiness rejects with `disposed`, the session signal
  aborts, the subscription and the mount go, and the session leaves the
  registry. The frame element, its page, and the status `ready` on screen
  stay, and the canvas hears `canvas-blur`. The watch of later loads lives on
  the signal of the effect, not of the session. So the frame still gets a
  fresh mount when it shows its assigned resource again. A second such load
  changes nothing more, a reload that the mount adopted ends nothing, and a
  frame of a custom adapter gets no watch. Reason: the viewer kept its session
  with the ended mount, a resolved readiness, and an `onReady` signal that
  never aborted. So markers, geometry, and the selection outline kept the
  evidence of the retired document, and a usage change set the frame to
  `error`, against the section "Later Loads" of
  `docs/protocol/mokly-frame-mount-lifecycle.md`. Rejected: option A of the
  finding, a session that stays in the registry with its mount and its
  readiness cleared, because each reader of the registry would need a new
  state. Every reader already handles a removed session: the geometry store
  drops its entry, markers find no session, inspection shows its waiting
  reason, and no usage update reaches the ended mount. The wider fix B, one
  private end callback for every end of a built-in mount, waits in
  `plans/follow-ups/shell-learns-of-mount-ends-only-at-loads.md`.
- After finding 2 of review round 2, which its check removed: when a later
  load ends a `postMessageAdapter` mount while the viewer still applies a usage
  change that came while the adapter mounted, the frame shows an error with
  Try again, although its page stays visible and usable. The adapter's own
  `load` listener ends the mount first and rejects the pending update with
  `disposed`. Those microtasks run before the viewer's watch of later loads,
  so the viewer sets the status `error` before it ends the session. The window
  is one round trip of the update, and it opens only when the usage changed
  while the adapter mounted. `sameOriginAdapter` and `temporaryPreviewAdapter`
  have no such window, because their `updateUsage` settles in microtasks. The
  same race ends in `error` on the primary branch and on `main`. The section
  "Later Loads" of `docs/protocol/mokly-frame-mount-lifecycle.md` keeps the
  rule of the call above that keeps the frame status `ready` when a load ends
  the mount, and the page gets a status line for the race. The status line
  links `plans/follow-ups/shell-learns-of-mount-ends-only-at-loads.md`, whose
  option B now gives a session that a load end ends before it is ready the
  rendered status `ready`, also when its status was `loading`. As first
  written, B ran its callback inside `dispose`, before those microtasks, so
  the frame would have stayed `loading`. Reason: the page states the intended
  behaviour, and the fix rule gives a Rare, Medium product bug that predates
  the branch `fix after merge`. Rejected: a fix in this branch, because the
  race predates the branch, its likelihood is Rare, and its fix is the end
  callback of B.

The docs implementor of the milestone made these calls on the same day:

- `docs/protocol/mokly-frame-adapter.md` had 248 lines, so the new rules did
  not fit under the cap of 250 lines. Its mount paragraph, from the time
  limits of a mount to the cleanup of late custom-adapter results, moved with
  the new section "Later Loads" to the new page
  `docs/protocol/mokly-frame-mount-lifecycle.md`. The adapter page keeps a
  section "Mount Lifecycle" that states the rule and links the new page, and
  its sentence on query parameters stays beside its mount validation. No
  heading moved, so each link to the adapter page stays. Reason: the
  `documentation` skill splits a page that passes the cap, and the mount
  paragraph holds the rules that the new rule changes. Rejected: a reviewed
  cap above 250 lines.
- The section "Diagnostics" of `docs/protocol/mokly-paths.md` says that on
  Windows the extraction of a base commit skips a module whose Git name holds
  a backslash or a colon, so the check of the defining modules does not see
  such a module. Reason: the section "Tree, Blob, And Source Archive Reads" of
  `docs/protocol/mokly-git.md` states that skip, so the page must not promise
  the Linux result there. The calls of Milestone 29 make the same choice for a
  Storybook folder below such a name.

### Design calls of Milestone 32

The orchestrator of the Milestone 32 workspace made these calls on
2026-12-07. Each settles a detail inside Cal's answer B of 2026-12-06 to
item 146. That answer approved one check of the Layers mark rule over every
Inspect copy of the design mockups as a test for the class. The briefs, the
reports, the counts, and the failure proofs are in
`.context/element-inspection/m32/`.

- The check runs in the existing test "a selection opens and marks its own row
  in the Layers tree, whatever its kind" of `tests/design_catalogue.test.ts`,
  over the one Serve of the example in that file. Its code is
  `layersMarkViolations` in the new helper
  `tests/helpers/design_layers_marks.ts`. Reason: each Node test file runs in
  its own process, so a new test file would serve and render the whole
  example a second time. A new test in the file needs five lines, and the
  file would then pass its 300-line cap. The mark belongs to the requirement
  of the opened row: the section "Open Rows" of
  `docs/protocol/mokly-viewer-layers.md` says that a selection opens its own
  row and marks it. Rejected: a new test file, which serves the example again,
  for about 25 seconds. Rejected: a move of another test of the file into a
  helper, which changes code outside the milestone.
- An Inspect copy is each Layers tree of a design document whose next sibling
  element is Inspect's details, as the Inspect body of the mockups draws them.
  A Layers tree without these details, such as a sample of the Layers tree in
  the design library, is no copy. The check reads every copy in the markup, in
  each document of each saved state. This includes the cleared copy that only
  a phone shows after a frame pick. A copy whose details hold no Selection
  section is outside the rule, and the check skips it. No copy does so on
  2026-12-07. A copy with more than one Selection section breaks the rule.
  Reason: the rule names the copies that draw both parts, and the markup holds
  each copy, whatever the CSS shows.
- The check tells the four kinds of the Selection section apart by marks that
  the other kinds do not draw. The hint draws its paragraph, apart from the
  note on element details. A selected element draws its Tag row. A selected
  frame draws the Frame chip in its head and its Variant and Scheme rows. A
  selected instance draws a component chip in its head and its source line,
  and no Tag row. A chip that names a screen is not a component chip. A
  section that matches no kind, or more than one, breaks the rule. The hint
  matches by its class, not by its words. Reason: the mockups name no kind in
  their markup, and the milestone changes no mockup. A change of the hint's
  copy then does not break the check.
- The check counts the marked rows of each copy, the rows with the selected
  state. It does not check which row has the mark. Reason: Cal's rule counts
  the marked rows. A check of which row has the mark would be stricter than
  his answer, and the direct checks of named states already compare the
  marked row.
- The check fails once for each of the four kinds that no copy shows. Reason:
  the rule names the four kinds, and a change of the markup must not let the
  check pass on no copy.
- A copy that shows a selected instance or element and draws no rows, such as
  a tree that waits for usage, breaks the rule. No copy does so on
  2026-12-07. Reason: the rule asks for exactly one marked row for these
  kinds, with no exception.
- Each **Related** entry of the 11 follow-up items that linked the deleted
  item keeps its place. It links the item at commit `b28ac2068`, the last
  commit that holds it, and it says what Cal chose and what now exists. Each
  reference in this plan becomes the same permalink, also the code span in a
  ticked TODO of Milestone 30, as Milestone 31 did for the item of
  Milestone 28. Reason: each item must stand alone after the merge, and the
  path names a deleted file.
- The docs pass corrected each line number of
  `tests/design_catalogue.test.ts` that a follow-up item cites. Two of them
  were already wrong before this milestone, in
  `plans/follow-ups/design-fit-exceptions-lack-expectations.md` and
  `plans/follow-ups/props-first-retry-values-unchecked.md`. Reason: the
  milestone moves the lines of that file, and a follow-up item for two stale
  numbers would cost more than the fix.
- No README names the new check. Reason: the READMEs that describe
  `tests/design_catalogue.test.ts` list only some of its checks, and none of
  its Layers checks, so no sentence becomes false.

The docs implementor of the milestone made these calls on the same day:

- The **Related** entries write the options of the deleted item in the past
  tense, such as "Its option C was a check of the phone sheet rules". Reason:
  C was never built, and "checks" would say that it runs.
- The entry in `plans/follow-ups/canvas-tab-links-pair-by-hand.md` names the
  rule that no check covers: each Close panel link opens a design whose phone
  documents draw no sheet. Reason: `tests/helpers/design_rules.ts` already
  checks that every link opens an existing design entry, so "no check reads
  the Close panel links" would be false.

### Design calls of Milestone 18

The orchestrator of the Milestone 18 workspace made these calls on
2026-12-08. Each settles a detail inside Cal's answers to decisions 13, 18,
19, 20, 21, and 22 and to items 127, 128, 129, 144, and 148. The briefs, the
reports, the counts, and the failure proofs are in
`.context/element-inspection/m18/`.

- In Inspect, a press or a click in a frame leaves keyboard focus where it
  was. The shell still takes Escape: a standalone shell hears it on its whole
  document, and an embedded root while focus is inside it. Reason: the
  frame's Inspect state stops the default action of the press under decision
  20's A and its press rule, and the move of focus into the page is part of
  that action. Rejected: a viewer that moves focus into the frame's document
  after each press in Inspect, because no page states that rule and it adds
  behaviour at the frame boundary. The section "Clicks By Tab" of
  `docs/protocol/mokly-viewer-selection-canvas.md` states it. The browser
  test "Escape pressed inside a frame clears the selection that a click in it
  made" now moves focus into the frame before Escape.
- When an Escape ends the highlight while one of its labels has focus, and
  the Browse tab does not show, focus moves to the selected tab of the right
  panel. Reason: the explorer page returns focus to the switch in the Browse
  tab and keeps it where it is in Inspect and Changes, and "where it is" no
  longer exists when the focused label goes with the highlight. The selected
  tab names the mode that the label press opened. Rejected: focus that falls
  to the page body, and a label press that moves focus to Selection on every
  press. The section "Highlight Components" of
  `docs/protocol/mokly-component-explorer.md` states it.
- In Inspect, the routed stage's Try again gives focus to its first preview
  frame once that frame's page takes input, while focus is still on nothing.
  The held first frame keeps the recovery while it waits, and the other
  frames take no focus from it. Reason: the recovery rule of
  `docs/protocol/mokly-viewer.md` names the first preview frame, and the hold
  of item 129 keeps that frame from focus until its Inspect state applies.
  Rejected: an exception from the recovery rule for Inspect, because the
  reader then loses their place, and a recovery that goes to the first frame
  that takes input, because that can be a later frame. The section "Clicks
  By Tab" of `docs/protocol/mokly-viewer-selection-canvas.md` is the one place
  that states the wait. The recovery rule of `docs/protocol/mokly-viewer.md`
  links it, and its table names the same content as before.
- The right panel tells the inspection owner which tab shows, for every
  entry. So a host's instance highlight in the Browse tab of a use case, a
  page, or a document also leaves its frames in mode `off`. Reason: decision
  21's A covers every highlight in the Browse tab, and only the right panel
  knows the shown tab of an entry without a workspace. Rejected: pages that
  say that only a workspace keeps a host's highlight in mode `off`, which
  leaves decision 21's A unmet for those entries.
- `docs/guides/start/upgrade.md` gets no note for the value `browse` of the
  public `PanelTab` and `CanvasDockTab` types. Reason: the unions only
  widened and no prop changed, and the section lists removed imports and
  props only.
  Note of 2026-12-09: the call on the value `"browse"` of `PanelTab` in
  [Design calls of Milestone 12](#design-calls-of-milestone-12) replaced
  this call for `PanelTab`.
- One part of the TODO of the rules of each mode, "A label in an entry
  without an Inspect tab only draws", is built in the label overlay and
  tested in `packages/viewer/tests/workspace_inspection_labels.test.tsx`. No
  browser test reaches it, because the shell disables Highlight components
  in a use case, the one such entry with registered components. The TODO is
  ticked, and `plans/follow-ups/use-case-highlight-unavailable.md` records
  the disabled switch, which predates this milestone.
- A selection made in the Browse tab, such as a Variants row, does not scroll
  Inspect while Inspect hides. Inspect shows Selection at its top when it next
  shows. Reason: Inspect's hidden body shares the panel's scroller, so its
  scroll moved the tab that showed (review finding 1). Rejected: a scroll
  region for each tab body, which
  `plans/follow-ups/right-panel-tabs-share-one-scroller.md` records for after
  the merge, because it changes the scroll model of the floating panel.
- `CanvasView` of `@mokly/ui/canvas-stage` keeps `fitted`, and its optional
  `movedBy` names the host's move of a view that Fit no longer places. Only a
  view that Fit placed refits after a resize, and only an unfitted view that
  the reader moved carries to the next entry of the same layout. The section
  "Pan, Zoom And Fit" of `docs/protocol/mokly-shell-canvas-stage.md` states
  the rule. Reason: the phone's pan above the panel sheet is the host's move,
  and it must not carry to the next entry (review finding 151). Rejected: a
  rename of `fitted` to `placed`, because `@mokly/ui` 0.26.0 ships `fitted`
  to hosts and its removal needs Cal's approval; and a record in the viewer
  alone, which must guess which view change the move made. On 2026-12-08
  Milestone 33 replaced `fitted` and `movedBy` with one field `placedBy`, under
  Cal's answer C to item 186, and the rule of the section stays.
- `movedBy` of `CanvasView` holds only `"host"`, so each placer of a view has
  one spelling: Fit is `fitted: true`, the reader is an unfitted view with no
  `movedBy`, and the host is `movedBy: "host"`. Reason: the field is not
  released yet, and a `"reader"` value would mean the same as no key (review
  finding 254). Rejected: a union on `fitted`, which rejects host code that
  compiled against 0.26.0, such as a spread of a view with `fitted: true`;
  and one field `placedBy` in place of `fitted` and `movedBy`, which removes
  the released `fitted`. Both needed Cal's approval. On 2026-12-08 Cal chose
  the field `placedBy`, and Milestone 33 built it on the same day, as the
  section "Design calls of Milestone 33" says.
- `panBy` of the canvas stage's handle keeps its two-argument form, and its
  optional third argument names who moves, `"reader"` by default. Reason: a
  host's call keeps its behaviour, and a required argument would be a new
  rule for hosts. Rejected: a required argument.

The implementors of the milestone made these calls on the same day. The
orchestrator accepted each one.

- The tabs and the panel:
  - The dock names the tab that the panel shows, not the stored tab. Reason:
    the two differ while the shell does not yet know whether the entry has
    Changes. Rejected: the stored tab, which names the wrong tab in that
    window.
  - A route that names an instance selects Inspect at each route
    installation, so also at a history step. Reason: a history step is a
    navigation. An embedded host's routes carry no instance, so the rule
    does not apply there.
  - When the destination lacks the kept tab, the selected tab becomes Browse
    once the shell knows the entry's tabs. So after a page, the next screen
    opens on Browse. Reason: navigation to an entry without the kept tab
    selects Browse. Rejected: a kept stored tab that brings Inspect back on a
    later screen.
  - A removed component keeps Inspect, and only a removed screen's previous
    version loses it. Reason: under the panel's rule for removed entries, a
    removed variant of a set keeps its props and its lists.
- The frame's Inspect state and the hold:
  - Every mount of the shell root gets the Inspect state, also a mounted
    frame that the canvas does not draw. Reason: "Clicks By Tab" names each
    current frame, and a hidden frame that shows later then needs no hold.
  - The `inspect` call goes out when the mount resolves, also while the
    session still applies usage, and the hold waits for the session to be
    ready. Reason: an earlier release, and a loading frame in Inspect takes
    no scrolling and no focus.
  - A rejected newest `inspect` call keeps the hold until a new mount.
    Reason: it applied nothing, and in `postMessageAdapter` a rejection means
    that the mount ended. Rejected: a release, which lets the page take input
    in an unknown state, and a retry.
  - A failed or outdated frame is held in Inspect, and its Try again, which
    stands outside the `<iframe>`, stays usable. Reason: the frame has no
    ready mount. A page whose mount a later load ended is held in the same
    way until the shell mounts the frame again, as
    `docs/protocol/mokly-frame-mount-lifecycle.md` now says.
  - A held frame's `<iframe>` takes no input: a press or a Tab does not reach
    its page, the wheel over it pans the canvas, and a second pointer makes
    the canvas's own pinch. A press, a drag, or a swipe of one pointer that
    starts on the held frame's box moves nothing, while a drag from the
    frame's label still pans. Reason: the hold is about the page, and
    `plans/follow-ups/canvas-touch-pinch-over-frames.md` says that the
    canvas's own pinch zooms there. Rejected: `pointer-events: none`, with
    which Tab still enters the page, and a shell layer over the frame.
  - Only canvas frames apply the hold. Reason: use case step frames and
    reading frames belong to entries without an Inspect tab.
  - A frame's own Try again in Inspect gives focus to the frame once its
    page takes input. Reason: the held frame refuses focus, which left focus
    on the page body.
- The canvas rules of each tab:
  - Escape and a click on the empty canvas in the Browse tab clear only a
    selected frame, and keep a component or element selection that Inspect
    made. Reason: the Browse tab draws no such selection, so the reader
    cannot see what an Escape would clear. Rejected: an Escape that clears
    every selection.
  - The Browse tab marks no frame for a kept component selection: the frame
    gets no lit label and does not become active. Reason:
    `design/canvas/browse/selection` draws no outline and lights no label.
    When Inspect shows again, the frame that holds the kept selection becomes
    the active frame.
  - A highlight label in Changes also selects its instance and selects
    Inspect. Reason: the selected instance shows in Selection, which Inspect
    holds, and Changes draws no selection. Rejected: a selection that Changes
    neither draws nor shows, and a label that only draws in Changes. The
    section "Highlight Components" of
    `docs/protocol/mokly-component-explorer.md` states it.
  - The inspection owner gives the frames of the highlight that shows their
    mode again at each change of the tab, with no new presentation. A host
    pick keeps mode `pick` in every tab, and a host's labels keep their press
    in every tab. Reason: a host's highlight can show while the tab changes,
    and the host features keep their rules in every tab.
  - A forwarded Escape ends the highlight once the key's dispatch is over, so
    the canvas's own Escape still finds the highlight and keeps the selection
    and the active frame. Rejected: a cancelable `mokly-shell-key` event,
    which changes every listener of the shell keys.
  - Focus returns to the switch after an Escape, a frame's `pick-end`, or a
    frame error only while the Browse tab shows. Reason: the explorer page
    says that focus stays in Inspect and Changes, where the switch does not
    show.
  - A removed entry's canvas follows the rules of Changes in every tab, so a
    removed previous version takes no selection.
  - A failed mode change at a change of the tab changes nothing, as the
    instance operations ignore a failed clear outside their target.
- The phone sheet pan:
  - Each request moves the canvas once, at a settle point, and the canvas
    does not follow the marks afterwards. After a page scroll to an
    instance, the pan waits until the drawn box equals a box read after the
    scroll. Rejected: a move as soon as the scroll ends, which can use the
    old box, and a pan that follows the marks until the reader's next input,
    which moves the canvas under the pointer.
  - The own example row of a set pans to the frame that it selects. A saved
    variant's row pans to the selected frame for the page that shows, and
    else to the frame that the variant's page selects next.
  - One rule serves every opener of the panel sheet, the dock and the pill
    alike: when the sheet opens from closed while the canvas draws a
    selection, the canvas pans that selection. A sheet that is closed drops
    a waiting request at once. Reason: the rule names a sheet that opens over
    a selection, whatever opens it. Rejected: a request at each opener,
    because the next opener can forget it. The docs check of this milestone
    found that the dock lacked the pan, which led to this call.
  - The pan moves the canvas by whole pixels: a move up rounds up, so the gap
    stays 8px or more, and a move down rounds down the page, so the entry
    bar stays clear. Reason: the canvas draws its section on whole pixels,
    so a fractional move landed up to half a pixel inside the gap. Rejected:
    a looser test with an exact distance.
  - The marks are the drawn selection with its handles and tags, a selected
    frame's label, and the highlight labels at the selection's depth: an
    instance that the highlight labels counts every label of the label
    layer, and a nested instance, whose depth the highlight does not draw
    yet, counts none. A frame selection ignores the labels, which the frame
    clips. Marks that fill the strip to within 0.05px fit. Reason: the
    section "Compact Layout" counts the labels at the selection's depth, and
    a nested label stands outside it (review finding 154). Rejected: every
    drawn label of the frame, which made a nested selection's marks taller
    than the rule's.
    Note of 2026-12-09: the call on the depth mark of the label layer in
    [Design calls of Milestone 19](#design-calls-of-milestone-19) replaced
    "a nested instance, whose depth the highlight does not draw yet, counts
    none". Milestone 19 draws the nested depth, also for a selected element,
    and the pan counts the labels of the layer when its depth mark names the
    selection.
  - A press on a link in the open panel sheet marks the route that the link
    requests, and the installation of that route pans the selection that the
    route names, also when the next entry's workspace mounts. A press on a
    panel link whose route is already installed pans that selection at once,
    such as the Variants row of the page that shows. A history step is no
    press, so it carries no mark and does not pan. Reason: a link in the
    sheet selects in the sheet, and its selection must stand above the sheet
    (review finding 152). Rejected: a listener for each list of links, such
    as the Variants list alone, which the next list forgets, and a pan at
    each route installation while the sheet is open, which also pans Back
    and Forward, a case that no requirement covers.
    Under the design call of 2026-12-08 in "Phone and compact layout", a
    selection that a press in the open sheet causes but does not name pans
    too, and `plans/follow-ups/sheet-pan-for-caused-selections.md` builds it
    after the merge.
  - A Used by link in the open sheet is one of the sheet's own controls, so
    its selection pans. The ticked sub-TODO of the pan names only the
    Variants of the Browse tab and Inspect's instance list, and this call
    adds the Used by links and every other link of the sheet whose route
    names a selection. Reason: the rule of the section "Compact Layout"
    names each selection in the open sheet.
    Note of 2026-12-09: Milestone 19 deleted Inspect's instance list. The
    rows of the Layers tree request the pan in its place.
  - The pan waits for the selection that the shown tab draws, and a press on
    the row of the frame that is already selected also pans, because it is a
    selection in the open sheet.
- The Selection note and the cloud drawings:
  - Selection shows `Loading element details…` only while the listed frame
    has a mounted session whose element details are pending. Reason: the
    viewer's own pending state covers a mount that still loads, and a frame
    with no session has no state. The note is plain and not a live region.
    Note of 2026-12-08: the first call of
    [Design calls of Milestone 8](#design-calls-of-milestone-8) replaced this
    rule. Selection takes the line from the rule of the Layers head, so the
    idle state and a ready map of another usage revision read as loading too.
  - The package prop is the boolean `elementDetailsLoading` of
    `InspectSelection`. Rejected: a status union, which Milestone 8 can add
    with the unavailable line.
    Note of 2026-12-08: the call on the `elementDetails` status prop in
    [Design calls of Milestone 8](#design-calls-of-milestone-8) replaced this
    boolean with the status union, with `"loading"` or `"unavailable"`.
  - The cloud drawings draw the Browse tab of a branch and Changes of a pull
    request, and no drawing opens Inspect, which keeps its tab in the strip.
    `published-inspect.tsx` became `published-browse.tsx`. Rejected: a drawn
    Inspect body that no drawing shows, and a third drawing that opens
    Inspect, which the plan does not ask for.
- The shipped guides say without a condition that a link does not follow in
  Inspect, and leave out the exception of a custom adapter without the
  `inspect` method, because no guide describes custom adapters at that level.

### Design calls of Milestone 21

The orchestrator of the Milestone 21 workspace made these calls on
2026-12-08. Each call settles an edge case inside a recorded decision or
answer, as the section "Process from 2026-12-05" says. The briefs and the
reports of the implementors are in `.context/element-inspection/m21/`.

- Escape steps up the canvas selection in Inspect for every kind of
  selection: the element steps of decision 2 and the component steps of
  decision 17's C. An Escape step reveals the Selection section, as each
  explicit choice does. Milestone 8 keeps the frame active after a step-up
  Escape. Reason: one rule of the selection serves every kind, the copy of an
  Escape from an element needs the element step, and the status lines gave
  this milestone the Escape from a nested component. Rejected: Escape for
  instances only, which leaves a second rule for elements to Milestone 8.
- The chosen copy is the range id `r-n` of the copy. Reason: the range id
  names a copy in the usage records and in the frame's boundary lists, and a
  label carries it.
- A ready usage of the same document that keeps the selected key, but no
  longer gives it the range of the chosen copy, gives the first copy. Reason:
  the instance did not leave the usage, so the clear rules keep it, and the
  first copy is the fallback of every rule without a copy. Rejected: a clear
  of the instance.
- A slot row names an entry writer by the entry's title, and an instance
  writer by the title of its component. Reason: the chip and the count line
  name a component by its title, and the mockups name the entry writer by its
  title.
- The open rows of the Layers tree stay across a new document of the same
  canvas frame, such as after a prop edit. A row id that names no row is
  ignored. Reason: the open rows belong to the frame that the reader opened
  them in, and a prop edit keeps the frame. Rejected: the default depth after
  each prop edit, which closes the reader's rows at each edit.
- The idle element state shows the loading line in the Layers head. Reason:
  the tree shows only in Inspect, where the read of a frame starts at its
  first show, so the idle state is the moment before that start. Rejected: no
  line for the idle state, which shows a line only one moment later.
- A selection opens the rows of its path, its own row included, when its path
  changes: at a new selection, and when the element rows join the tree. It
  also opens a row that the reader closed before. These rows then stay as the
  reader leaves them, also after the selection clears. Reason: the pages say
  that a selection opens its path and its own row, and that a clear keeps
  each row as the reader left it. Rejected: a path that stays open while the
  selection holds, which stops the reader from closing a row on it and closes
  its rows at a clear.
- The copy of a route and of the host's `scrollToInstance` comes from one
  boundary list that the viewer asks of the frame after the selection or the
  scroll. A list measured before does not count, and a failed request keeps
  the copy. Reason: the rule names the first list after the selection or the
  scroll, and the viewer's own request is that list in every tab, whether or
  not a highlight or a marker measures. Rejected: the next list of the shared
  geometry scheduler, which measures only while a highlight or a marker asks.
- The side of "beside", for the scroll to a later copy that holds no element:
  the numbered child after the recorded place first, else the child before
  it, else the parent element of the place, else a scroll by key. Reason: a
  later copy usually lies below the view of the frame, so the scroll goes
  down. The nearest-view scroll of the frame then puts the element after the
  copy at the bottom edge, with the text of the copy right above it in view.
  Rejected: the element before the place first, which on such a scroll leaves
  the text of the copy just below the view. This is the side that the call of
  the orchestrator of Milestone 27 of 2026-12-04 left to this milestone.
- Only the host's `scrollToInstance` moves the chosen copy. The scroll of a
  row of Inspect's instance list keeps its copy. Reason: Cal's answer B of
  2026-12-04 to item 142 names the host call, and a row gives its own copy.
  - Note of 2026-12-09: Milestone 19 deleted Inspect's instance list. A press
    on a Layers row selects the instance with the row's own copy and scrolls
    the frame's page to that copy, so the host's `scrollToInstance` stays the
    one scroll that moves the chosen copy of a selection.
- The count line counts instance records, so an instance with copies counts
  once. Reason: the head takes the count line of the Components section,
  which counts records.
- A host `scrollToInstance` that rejects leaves the selection and its chosen
  copy as they are. Reason: the copy follows the copy that the scroll brings
  into view, and a rejected scroll brings none. The section "Chosen Copy" of
  `docs/protocol/mokly-viewer-instance-copies.md` spells it out, with no new
  requirement.
- A selection with a copy that its caller gives, on a frame that the viewer
  cannot inspect yet, keeps no copy until the usage of the frame becomes
  usable. Such a frame's page loads, or its usage is not ready or lies beyond
  the inspector's bounds. The next reconcile then names the first copy.
  Reason: one guard of a session's usage serves every copy rule, and the first
  copy is the fallback of every rule without a copy.

The `non-ui implementor` of the milestone made these calls on the same day,
and the orchestrator accepted them:

- Escape clears when the evidence that it reads is missing: no ready usage
  that the viewer can inspect, or no checked map for an element step.
  Reason: it cannot know the level above.
- Escape acts only on the document that holds the selection. On another
  document, or on a frame that is not ready, it clears. Reason: a step on a
  replaced document would read the ranges of another document.
- Escape from a chosen copy that the usage no longer gives the key steps
  from the first copy, as the next reconcile of the selection gives.
- A ready element state whose map does not match the current usage of the
  frame counts as loading, with component rows alone. Reason: element
  numbers of another usage revision can point at the wrong rows.
- A frame whose page failed to load gives the Layers head the unavailable
  line, as a frame that holds no page does.
- A map that breaks a rule that only the writer checks still gives a finite
  tree. Each row stands under a row that comes earlier in page order, else
  under the element of its place. A region with neither an element nor a
  place stands at the end. Reason: graceful handling of data that no reader
  can fully check.
- A missing instance record or slot record gives an empty name, and a slot
  without a record names the entry as its writer. Valid usage has no such
  case.
- A chosen copy that the usage no longer gives the key marks the row of the
  first copy, as the reducer gives.
- A boundary list applies only while its request is the newest one and the
  selection is the same. When a click, an Escape, a label press, or a
  reconcile moved the copy in between, the list changes nothing.
- A list from a replaced document counts as a failed request, so the copy
  stays. A listed range that is no copy of the key is not used.
- A selection with a copy that its caller gives keeps that copy only while
  the ready usage gives it to the key, else the first copy.
- The scroll to a chosen copy rejects with `missing-instance` when it cannot
  name the instance for a scroll by key, as `scrollToInstance` does.

### Design calls of Milestone 8

The orchestrator of the Milestone 8 workspace made these calls on 2026-12-08.
Each call settles an edge case inside a recorded decision or answer, as the
section "Process from 2026-12-05" says. The briefs and the reports of the
implementors are in `.context/element-inspection/m8/`.

- Selection takes the element-details line of the frame that Inspect lists
  from the rule of the Layers head: one rule of the frame's usage and element
  state. So the idle state before the first read, and a ready map of another
  usage revision, read as loading in Selection too, and a frame without a
  session shows no line. Reason: the design call of 2026-12-04 in "The Layers
  tree" and review finding 304 of Milestone 18 say that both places take the
  lines from one source. This replaces the call of the Milestone 18
  implementors in "Design calls of Milestone 18" that Selection shows
  `Loading element details…` only while the listed frame has a mounted
  session whose element details are pending. Rejected: that pending-only
  rule, under which Selection showed no line while the Layers head showed the
  loading line.
- The hover outline does not show where a click would select what is
  selected already. Reason: such a click changes nothing, as the hover rule of
  Cal's answer A to item 141 says for the own text of the selected instance.
  Rejected: an outline over the selection, which doubles the selection's
  outline and its name tag.
- While Highlight components is on, the hover outline follows the click: it
  outlines the highlighted component under the pointer and never an element.
  Reason: hover shows what the next click selects, and under the highlight a
  click selects components only.
- During a host's element pick, in every tab, the hover outline shows the
  element under the pointer, and the canvas's own outline shows during no
  host pick. An instance pick keeps its presentation and gets no outline.
  Reason: the section "Element Pick" of
  `docs/protocol/mokly-viewer-element-host-features.md` gives the element pick
  the outline, and a pick takes the click in every tab, so the outline of
  Inspect would show a click that the pick takes. Rejected: the outline of
  Inspect during a pick.
- `InspectSelection` of `@mokly/ui` takes one status prop, `elementDetails`
  with `"loading"` or `"unavailable"`, in place of the boolean
  `elementDetailsLoading` that the Milestone 18 implementors chose in "Design
  calls of Milestone 18". Reason: that call named a status union for
  Milestone 8, with the unavailable line, and the boolean is in no release, so
  it is no removal against `v0.26.0`. Rejected: the boolean as an alias.

The implementors of the milestone made these calls on the same day. The
orchestrator accepted each one.

- The hover outline:
  - The outline is hidden from assistive technology. Reason: it follows the
    pointer and only shows ahead of time what a click selects. After the
    click, the selection and the Selection section name the result, and the
    Layers tree is the keyboard path. Rejected: an image with a name, which a
    screen reader finds as a node that changes at each pointer move, and a
    live region, which announces each pointer move.
  - A `geometry` event of its frame ends the outline until the next hover.
    Reason: the page can move under a pointer that rests, and the frame sends
    no hover until the pointer moves. Rejected: a new measurement of the same
    target, which after a scroll follows the element away from the pointer.
    Cost: on a page that changes all the time, the outline comes back only at
    the next pointer move.
  - The compact layout draws no hover outline, also during a host's element
    pick. Reason: the rule that a phone draws no hover has no exception.
    Rejected: a pick outline in the compact layout.
  - The hover's measurements never end a host pick. Reason: a hover is no
    host request, and the milestone keeps how and when a host pick ends.
    Rejected: measurements through the pick's requests, which can end an
    active pick at a failed request.
  - A late hover exit of another frame keeps the outline. Only an exit of the
    frame of the current hover ends it. Reason: each frame sends its own
    events, so the exit of the frame that the pointer left can come late.
    Rejected: an outline that every exit ends.
  - A new hover target removes the old outline at once, and the new outline
    shows when its box arrives. Reason: the outline never shows a target that
    the click would not select. Rejected: the old outline until the new box
    arrives.
  - For a key with one copy, the outline takes the boxes of the `hover` event
    only while the usage revision of the event stands, else it reads the
    boundary list. Reason: the event's boxes belong to the usage that the
    frame measured.
- The clicks and Escape:
  - One accessor gives the checked map: a ready map counts only when its
    region table matches the frame's current usage. The clicks, the hover,
    Escape, the Layers model, the element box, and the element-details line
    read it. Reason: element numbers of another usage revision can point at
    the wrong rows, and one accessor keeps the rules in agreement. Rejected:
    the raw ready state that the clicks and Escape read before. This extends
    the call of the Milestone 21 `non-ui implementor` on a ready element state
    whose map does not match the current usage to every reader.
  - Only the Highlight components switch makes clicks select components only.
    A host's own instance highlight in Inspect keeps the element clicks and
    their hover. Reason: the rule names the switch, and the frame still
    reports `element` in mode `highlight`. Rejected: components only under
    every highlight.
  - The record that takes the selection back after a click that follows a
    link starts again at each click. A navigation restores only the selection
    before the latest click, when that click selected. Reason: a click that
    selected nothing kept an earlier click's record, so its link could undo
    the earlier click. Rejected: the old record.
  - One Escape listener of the canvas decides the step and the active frame:
    the canvas's active frame asks the selection to step, and a step keeps the
    frame active. Reason: no race and no dependence on the order of effects,
    and the shell keys keep their order. Rejected: two listeners with a
    shared flag, and a deferred decision in the active frame.
  - Escape changes no selection while the stage shows no canvas: its loading
    or unavailable state, or the state of a removed variant. Reason: Escape
    acts only on the selection that the canvas draws. Rejected: a second
    listener in the selection only for that state.
- The selected element:
  - The element's box is measured again when the frame's checked map
    changes, as after a prop edit. Reason: the outline must not stay empty
    until the next `geometry` event.
  - The line `Element details aren’t available for this frame.` shows in
    Selection only with an instance selected. Reason: the inspector design
    states the line in the instance paragraph, and the mockups draw it only
    there. An element selection clears on such a frame. Rejected: the line in
    every state, as the loading line does, and the line also with an element
    selected, a state that cannot occur.
  - The chip of a holding component is a button that selects that instance,
    and the chip of an element that belongs to the entry is a picture.
    Reason: the product selects the instance in place and has no address for
    it, and the entry has no instance to select. Rejected: a link with an
    address.
  - Selection gives no source line for a holding component whose use records
    no source, and none for an entry without a known file. Reason: the rule
    names the line where the holding component is used, and the entry's file
    would name the wrong place. Rejected: the entry's file as a fallback.
  - The size, the box model, and the source of an element are optional, and a
    missing value removes only its row or its part. Reason: a frame or a
    custom adapter can give no box model, as for an instance.
- The wiring of the shell:
  - While the frame of a selected element reads and checks its map again,
    such as after a usage update of the same document, Selection shows the
    hint with the loading line, and the canvas draws no outline of the
    element. The selection stays, and its details come back when the check
    passes. Reason: until the check passes, the element's number can point at
    the wrong row. Rejected: the last details, which can name the wrong
    element.
  - An element outside every component belongs to the entry of its own frame.
    On a variant set, that entry is the frame's variant, with its title and
    its file. Each variant of a set takes its source file from its parent's
    document (`crates/mokly-catalogue/src/prepare_entry.rs`), so the frame's
    variant and the routed entry give the same file, and only the title
    differs. Reason: the chip names the variant that the frame shows.
    Rejected: the routed entry, whose title names another variant.
  - A press on the chip of the holding component scrolls no page. On a phone
    it requests the pan above the open panel sheet, as each control of the
    sheet that names a selection does. Reason: the holding component holds
    the selected element, so it stands in view. Rejected: a scroll to the
    instance, which can bring another copy into view.
  - The hover outline is cut to the edges of its frame, as the selection is,
    and it draws after the selection. Where the two boxes meet, the hover's
    name tag then stands over the selection's name tag, as
    `design/canvas/elements/hover` draws it. Rejected: the selection's tag
    over the hover's tag, which hides what the next click selects.
  - A use case draws only the outline of a host's element pick on its step
    frames, which read the map of their screen view. It has no Inspect, so it
    draws no outline of what a click selects. Reason: the pick offers the
    elements of each Current frame with element details. Rejected: no pick
    outline on a use case.
- The protocol pages: the rules of the hover outline moved from the section
  "Escape And Hover" of `docs/protocol/mokly-viewer-element-selection.md` to a
  new section "Hover Outline" of
  `docs/protocol/mokly-viewer-selection-presentation.md`, for the 250-line
  cap. "Escape And Hover" keeps one sentence with a link, because code
  comments, the shell README, and three pages link that heading. The pick
  outline is the one exception to "Hover draws no outline" in the Browse tab
  and in Changes in `docs/protocol/mokly-viewer-selection-canvas.md`.
- The shipped guides:
  - `docs/guides/catalogue/browse.md` keeps its sentence on the Browse tab,
    and the Escape rule follows the sentence on Inspect, because an Escape
    steps up a selection only in Inspect. It names the Escape that turns off
    Highlight components, and not the host pick, because no shipped guide
    describes a host pick.
  - `docs/guides/catalogue/details.md` says that no outline shows where a
    click would select nothing, such as on a component's own text. Rejected:
    "nothing new", which could make a reader expect no outline over the
    selection, a rule that the protocol page did not state then.
  - The chip of an element outside every component "names the entry", not
    "the screen", because on a component's own page the entry is the
    component.
  - The source is "its place in the source", one phrase for the element's own
    line, the line where its holding component is used, and the file alone.
  - The section does not quote the empty hint or `Loading element details…`,
    and it does not name the padding redline of an element, because it starts
    with the action and the text for a component does not name the redline.
  - The sentence "the link does not follow" stays without a condition, under
    the guide call of Milestone 18.

The orchestrator of the Milestone 8 workspace made these calls on 2026-12-08,
in the fix round of the first review of the milestone. Each call settles an
edge case inside a recorded decision or answer, as the section "Process from
2026-12-05" says.

- The selected component of a click is a place: the chosen copy of a selected
  instance, else the first copy, or the copy that holds a selected element. A
  click on another copy of that instance selects that copy first, where the
  click names its copy: a copy holds the clicked element, or only one copy
  lies directly in it, or the key has one copy. A click that names no copy
  keeps the key rule, so a fallback to the first copy never moves the
  selection. The hover outline shows the same. While Highlight components is
  on, every click selects its component, as before. Reason: the outline,
  Escape, and the holder chip already use the chosen copy, and a click on
  another place of the same instance then selects that place first, as a click
  on another component does. This settles an edge case inside Cal's decision
  of 2026-12-02 on the component that decides a click and his answer of
  2026-12-04 on the chosen copy. It replaces the reading in the Related lines
  of the deleted items
  [`second-click-on-instance-text-leaves-it.md` at commit `e5871be8f`](https://github.com/mokly-ai/mokly/blob/e5871be8f82bb978f00fedb31f1a1929975f3a93/plans/follow-ups/second-click-on-instance-text-leaves-it.md)
  and
  [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md),
  under which a click on another copy counted as a click on the selected
  component. Rejected: the key rule, under which a reader reaches another copy
  only through Escape; a place rule only for a selected instance; and a rule
  under which a fallback copy can move the selection. The section "Clicks" of
  `docs/protocol/mokly-viewer-element-selection.md` and the section "Chosen
  Copy" of `docs/protocol/mokly-viewer-instance-copies.md` state the rule.
- One entry point of the click rule decides for each tab and each claim what
  a click selects, and the hover outline asks the same function. Only the
  Highlight components switch makes a click select components only. Reason:
  no caller can then skip the tab and claim rule or pass its own components
  rule, and the hover keeps only its own rules: the compact layout, the pick
  outline, and the check for what is selected already. Rejected: a helper
  that each caller calls before the click rule, which a caller can skip.
- The hover outline reads the canvas mode of the clicks and the shell's layout
  itself. Its name tag stands over the selection's name tag by its stacking
  rule, whatever the order of the two marks. This replaces the order "draws
  after the selection" of the implementors' call above on the cut of the
  outline. Reason: the layout, the stacking, and the canvas mode then each
  have one owner, so a later caller or mode rule cannot split them. Rejected:
  a layout that each caller passes, a canvas mode that the hover computes
  apart from the clicks, and a screenshot test of the stacking, which would be
  the first screenshot baseline of the repository. The section "Hover Outline"
  of `docs/protocol/mokly-viewer-selection-presentation.md` states the cut and
  the stacking.
- The count of a section head in Inspect, such as the frame label
  `Desktop · Light` of the Selection head, never breaks inside. When the chip
  and the count do not fit on one line, the count moves whole to the next line
  and stays at the right edge. The folded sections keep their heads. Reason:
  the element chip with its instance id, such as `Action · primary`, is longer
  than an instance chip, and at the 284px panel the label broke as
  "Desktop ·" and "Light". Rejected: a count that breaks inside, which reads
  as two values, and an ellipsis on the chip, which hides the component's
  name. The mockups draw the 312px panel, where the label fits, so their
  stylesheet needs no change. The section "Selection" of
  `docs/protocol/mokly-component-inspector-design.md` states the rule.

The implementors of the fix round made these calls on the same day. The
orchestrator accepted each one.

- The place of a selected instance is its kept copy: the chosen copy while
  the frame's usage gives it, else the first copy. That is the copy that the
  canvas outline draws and that Escape steps from. Rejected: the raw chosen
  copy, because an instance selected before its usage was ready has no copy,
  and a click that names its first copy would then select the instance again
  in place of its element.
- A key with one copy counts as named, and a key without a copy in the
  frame's ranges gives no copy. Reason: one copy is unambiguous, so the
  selected copy and the clicked copy are the same, and no result changes.
- Highlight components ignores the place: each click selects its component,
  as before. The hover outline then hides only over the selected copy,
  because it compares places.
- The clicks read the frame's checked map and its ready ranges at each click
  in every tab, before the tab and claim rule. Reason: one entry point, and
  the hover already reads the same at each hover in every tab. Cost: for a
  malformed usage, the read that
  `plans/follow-ups/valid-frame-usage-throws.md` records can now throw at a
  click outside Inspect too. Rejected: a lazy read inside the click rule,
  which complicates both callers and every test, and a cheap gate before the
  reads, which is the second copy of the rule that one entry point removes.
  Note of 2026-12-08: the second review fix round of this milestone made the
  usage guard read malformed usage as unavailable (finding 204 of round 2),
  so neither a click nor the hover throws for it.
- The Selection source line breaks a path only after a slash. Each folder
  with its slash is one part, and the file name with its line number is the
  last part, so a line number never stands apart from its file name. A part
  wider than the line breaks inside itself and stays inside the panel. A path
  that ends in a slash draws no empty part. Reason: the mockup draws the path
  in parts, and a part rule keeps a hyphen in a name from breaking it.
- Only the head of an open section lets its count move to the next line. The
  head of a folded section, such as Props or Components, keeps its layout, and
  its count still never breaks inside. Reason: a fold's count sits in its
  title, and a chevron follows the title, so a wrap there would push the
  chevron to its own line. Rejected: the wrap on every head, and a new class
  on the head, which needs a markup change.

### Design calls of Milestone 33

The orchestrator of the Milestone 33 workspace made these calls on
2026-12-08. Each settles an edge case inside Cal's answers of 2026-12-08 to
items 184 (B), 185 (B), and 186 (C), as the section "Process from
2026-12-05" says. The briefs, the reports, the logs, and the failure proofs
are in `.context/element-inspection/m33/`.

- A host call that clears, `highlightInstances([])`, `highlightInstance(null)`,
  or `highlightElements([])`, also ends an active pick of either target once
  with `cancelled`. Reason: the clear takes the inspection claim from the
  pick, removes the pick's masks and labels, and sets each frame to mode
  `off`, so a kept pick is a pick that the reader cannot see, and the element
  pick already ended there. Rejected: a pick that survives a clear. The
  section "Selection, Events And Imperative Use" of
  `docs/protocol/mokly-viewer-selection.md` and the section "Multi-Instance
  Highlight" of `docs/protocol/mokly-viewer-markers.md` state it.
- The end comes when the other owner takes the claim, during its call and
  before its promise settles, also when that call later rejects. A call that
  rejects before it takes the claim keeps the pick, such as
  `highlightInstances` with a reference that matches no frame, or
  `highlightElements` whose measurement of its references fails. Reason: the
  rule names the moment that another owner takes over, and a call that never
  takes over changes nothing. Rejected: an end at the settled promise, which
  lets the host see a highlight while its pick is still active. The section
  "Selection, Events And Imperative Use" states it, with this decision.
- The evidence restore of an instance pick keeps the pick and follows the new
  claim of kind `pick` that it takes. A restore that fails still ends the pick
  once with `evidence`. Reason: Cal's answer B names the restore as not
  another owner. The section "Selection, Events And Imperative Use" states
  it.
- Another owner that comes while a pick activates cancels the activation: the
  `startPick` promise rejects with `disposed`, and no event fires. Reason: the
  selection contract says that only an activated pick emits an end event.
  Both targets did this before. The section "Selection, Events And Imperative
  Use" states it.
- The end at another owner runs `onPickEnd` at once, inside that owner's
  call, as the element pick did before. Reason: one timing for both targets.
  The delivery of every pick event after the viewer's work stays with
  `plans/follow-ups/pick-end-callback-runs-inside-viewer-work.md`, whose
  option E covers these paths. Rejected: a deferred end for the new path
  alone.
- The end at another owner leaves the new owner's work alone: it ends the
  pick through the pick lifecycle, not through the clear of the whole
  inspection, which would cancel the new owner's operation.
- New usage of a frame of an active element pick that is not ready or not
  valid ends the pick once with `evidence` at once, in the same run of the
  registry change that adopts the usage. Reason: Cal's answer B ends the pick
  for such usage, and an end at once keeps the rule that a pick runs only on
  valid usage, so the clause that
  `plans/follow-ups/element-pick-conditions-change-nothing.md` names stays
  unreachable. Rejected: an end after a wait, which lets a pick run on
  invalid usage. The section "Element Pick" of
  `docs/protocol/mokly-viewer-element-host-features.md` states it.
- For ready and valid new usage, the viewer waits for the map read and the
  runtime check of the new usage revision, as at the start of a pick, and
  then starts the frame's pick again. Every other result of the wait ends the
  pick once with `evidence`: a failed check, a map that does not match the
  new usage, and an update that the frame rejected. A wait whose frame a
  removal or a newer update took over ends nothing. Reason: each of these
  leaves the frame without element details for its new usage, and `evidence`
  is the reason of an evidence invalidation. Rejected: a pick that goes on
  without that frame, which drops a frame and tells the host nothing. The
  section "Element Pick" of the element host features page states it, with
  this decision.
- The restart sets the frame's instance mode `off` and then calls
  `pickElements(true)`, as the start of a pick does, for that frame only. A
  rejected call of the restart ends the pick once with `error` and one
  `frame` error, as an element request error during a pick does. Reason: the
  section "Element Pick" of `docs/protocol/mokly-frame-elements.md` says that
  the viewer sets mode `off` before it starts an element pick, and errors end
  a pick with `error`. The section "Element Pick" of the element host
  features page states the `error` end.
- A click in the frame picks nothing from the usage update until the
  restart's `pickElements(true)` settles, also after the new check passed.
  Clicks in the other frames of the pick still pick, and the frame's `error`
  and `pick-end` events keep their routes. Reason: the element host features
  page says that a click between the update and the restart picks nothing,
  and the frame stops no link click before its pick starts again. The section
  "Element Pick" of that page states it.
- A usage update of a frame of an element pick that still activates cancels
  the activation with `disposed` and no event, as before, under the section
  "Viewer Coordination" of `docs/protocol/mokly-frame-usage.md`.
- `placedBy` replaces `viewPlacer`, which goes. Fit gives `"fit"`, a zoom
  gives `"reader"`, a pan of the reader gives `"reader"`, and a pan of the
  host gives `"host"` for a view that Fit or the host placed and keeps
  `"reader"` for the reader's view. `CanvasMover` stays the type of the third
  argument of `panBy`. Reason: one field gives each placer one spelling,
  under Cal's answer C. The rules of the section "Pan, Zoom And Fit" of
  `docs/protocol/mokly-shell-canvas-stage.md` do not change, and the
  paragraph of `CanvasStage` in `packages/ui/README.md` states the field.
- The upgrade guide lists only the removed `fitted`, because no release
  shipped `movedBy`. It names no `disposed` rejection of `startPick` at
  another owner, because `main` already rejected a cancelled activation with
  `disposed`, so that rule is no change for a host. The viewer API docs state
  it. The guide leaves out the restart of the element pick, because no
  release has the element pick yet.
- The usage update tests of
  `packages/viewer/tests/element_pick_usage_update.test.tsx` use a new small
  Node harness, `packages/viewer/tests/usage_update_harness.tsx`, because no
  Node test could drive a usage update under the host bridge, and
  `MoklyViewer` remounts at a new `index` or `detail`. The other cases of
  option D of `plans/follow-ups/element-features-lack-usage-update-tests.md`
  stay with that item, which can reuse the harness.
- The case "An evidence restore keeps an active pick, with no `onPickEnd`" of
  the TODO of viewer tests for item 184 is the existing browser spec "same-origin
  ready evidence restores active pick on retained frames" of
  `tests/browser/viewer_evidence.spec.ts`. It asserts the restore with no end
  event, and it failed when the restore took its own claim as another owner's.
  Reason: the `testing` skill tests each requirement once, at the level of the
  test that exists. Rejected: a Node copy of the same case.
- A usage update of a frame whose mount has no `updateUsage`, during an
  element pick, gets the restart too, and the end reason then depends on
  timing. `plans/follow-ups/element-pick-end-at-mount-replacement.md` records
  it for after the merge, because only a custom adapter without
  `updateUsage` meets it.

The `non-ui implementor` of the milestone made these calls on the same day,
and the orchestrator accepted them:

- The claim watch ends a pick only when another owner's claim becomes active,
  and a host clear ends the pick in its own call. Reason: the controller
  releases the claim of a pick whose own start fails, and that release
  publishes a state with no active claim. A watch that ends at every loss of
  the claim reads it as another owner: a failed restore then ends with
  `cancelled`, not `evidence`, and a failed `startPick()` rejects with
  `disposed` without its `frame` error. Four browser specs failed with such a
  watch. Rejected: a watch that ends at every loss; a watch that starts after
  `startPick` resolves, because a host highlight in that window then ends
  nothing; a controller whose failed `startPick` keeps its claim, which
  changes the controller's contract; and a check of the empty state in a
  microtask, which breaks the end at once.
- A new pick activation raises the fence of the public operations, so a late
  failure of an earlier highlight leaves the new pick alone. Reason: under B,
  a highlight that ended the pick stays the newest public operation, and its
  catch cleared the inspection when a later pick took the claim, which
  cancelled the new pick's activation with `disposed`. Two rows of
  `tests/browser/viewer_inspection_ownership.spec.ts` failed without the
  fence. The selection page already says that late work cannot affect a
  replacement. Rejected: a check of the active claim in the highlight's
  catch, which leaves the same path in the catch of the restore.
- The instance pick reads its claim from the controller's state when
  `startPick` returns. Rejected: a `startPick` that returns its claim, which
  changes the controller API for one caller.
- The click hold is a set of its own for each pick, so the routes of the
  frame's `error` and `pick-end` events, which follow the frames of the pick,
  stay. A late wait cannot change the set of a newer pick. Rejected: a
  smaller set of the frames of the pick, which changes those routes.
- The restart ends the pick through the element pick's own end, as the other
  asynchronous ends of the element pick do, so a pending host operation keeps
  its work. It waits with `preparePick`, the call of the pick start, which
  reads the map, runs the first check, and runs one more check after a
  `geometry` event. A rejection of the wait itself ends the pick with `error`
  and one `frame` error, as a rejected frame call does; that wait does not
  reject today. The restart calls the end outside its catch, so an exception
  of the host's `onPickEnd` stays the host's own and surfaces as an unhandled
  rejection. `plans/follow-ups/pick-end-callback-runs-inside-viewer-work.md`
  records how each end of the element pick delivers a host exception.
- The clear ends the pick after the controller's clear published its state,
  so the pick's own cancel finds no claim and sends no second `off`. The clear
  stays handled when `onPickEnd` throws.
- A ready update adds no frame that was not in the pick: only the frames of
  the pick start again.
- The `labels` rows of `tests/browser/viewer_inspection_ownership.spec.ts`
  also call `highlightInstance` during the active pick, so their expected end
  is `cancelled` too, as for the `highlight` rows. Reason: Cal's answer B
  gives this end, and each row keeps its check that the replacement pick
  survives the late work. Rejected: `navigation` for the `labels` frame row,
  which contradicts answer B.

### Design calls of Milestone 19

The orchestrator of the Milestone 19 workspace made these calls on
2026-12-09. Each call settles an edge case inside a recorded decision or
answer, as the section "Process from 2026-12-05" says. The briefs and the
reports of the implementors are in `.context/element-inspection/m19/`.

- Both label layers, the shell's overlay of Highlight components and a
  host's label layer, take the place above, the move below, the copy rule,
  and no top clamp. The shell's overlay keeps its left clamp. Reason: Cal's
  answer C to item 123 and his answer B to item 145 name every label, and
  answer B names the top edge only. Rejected: the new places in the shell's
  overlay alone, which leave a host's labels on the old rule.
- A label of either layer gives way where a name tag of the canvas selection
  covers it. The rule that the selected copy's label gives way, also below
  its box, holds only for Highlight components in Inspect. Reason: the section
  "Selected Instance" of `docs/protocol/mokly-viewer-selection-presentation.md`
  names that rule for Highlight components in Inspect, and the cover rule for
  any selection. Rejected: the selected-copy rule for a host's highlight,
  which no page states.
- The element labels of a host's element highlight lose the top clamp only.
  They keep their place above their boxes and do not move below. Reason:
  answer B to item 145 names the top edge of every label layer, and answer C
  to item 123 names the labels of highlighted instances. Rejected: the move
  below for element labels.
- The hover outline's name tag never moves a label and never makes one give
  way. Reason: the labels follow the selection, not the pointer, so they do
  not move while the pointer moves. Rejected: a give-way under the hover's
  name tag, which changes the labels at each pointer move.
- The nested focus of the highlight follows the canvas selection while
  Inspect shows, by the holding component. Other selections, the other tabs,
  and the other frames keep the outermost depth, as built before. Reason: the
  section "Highlight Components" of `docs/protocol/mokly-component-explorer.md`
  names a selection in Inspect. Rejected: a focus that stays while Inspect
  hides.
- A Layers row under the pointer outlines what a press of that row selects:
  its own copy or its element, under every highlight state, as the call of
  Milestone 27 on a frame without element details already does. Reason: the
  outline shows what a selection would be, and the row's press ignores the
  highlight. Rejected: the click rule of the highlight, which would outline a
  component where the row selects an element.
- The split of Inspect persists as the catalogue's width does: a standalone
  shell remembers it for each origin, and an embedded viewer keeps it for the
  mount. Reason: the section "Place And Size" of
  `docs/protocol/mokly-viewer-layers-layout.md` keeps the split as the
  catalogue's width is kept. Rejected: a stored split in an embedded viewer,
  which the catalogue's width does not have either.
- The canvas selection's marks, its outline, its handles, its name tag, and
  its size tag, read crisp over a highlight's scrim, as the mockups draw
  `design/canvas/layers/default/highlight-nested`. Reason: the brief of the
  milestone says that the product matches the mockups of Milestones 16, 26,
  and 30, which settles the side of the mismatch, and Cal's answer C gives
  the name tag the label's place, so that the selection's name reads there.
  A dimmed tag defeats that. No page stated the stacking. Rejected: dimmed
  tags with redrawn mockups. The section "Highlight Masks And Bounds" of
  `docs/protocol/mokly-component-inspection-boundary.md` states the rule.
- A highlight's scrim also leaves the hover outline's marks clear, its ring
  and its name tag. Reason: the hover's name tag names what the next click
  selects, the same reason as for the selection's marks, and under the scrim
  its text reads at 1.47:1 in Light and 1.57:1 in Dark, under the 4.5:1 that
  `docs/protocol/mokly-viewer-appearance.md` asks of text. The process of
  2026-12-05 gives this edge case inside a recorded decision to the
  orchestrator. Rejected: a dimmed hover tag. The orchestrator made this call
  in review round 1 of pull request #797, finding 203. The section
  "Highlight Masks And Bounds" of
  `docs/protocol/mokly-component-inspection-boundary.md` states the rule, and
  its status line links `plans/follow-ups/hover-tag-dims-under-highlight.md`,
  which builds it after the merge.
- The thumbs of the scroll regions of the Layers rows and of Inspect's
  details draw in the control edge colour, `--chrome-control-edge`, as the
  separator's grip does. Reason: the control rule of
  `docs/protocol/mokly-viewer-palette.md` and the contrast rule of
  `docs/protocol/mokly-viewer-appearance.md` ask 3:1 for control graphics,
  and a thumb is one. The palette page now names the scroll thumb in its
  control rule. Rejected: the mockups' hairline thumb, about 1.57:1 in Light
  and 1.83:1 in Dark. The orchestrator made this call in review round 1 of
  pull request #797, finding 201. `plans/follow-ups/scroll-thumb-theme-role.md`
  holds the wider fix, a theme role for scroll thumbs.
  Note of 2026-12-09: the orchestrator's call on finding 502 of review round
  2 narrowed the control rule to the thumbs that the shell colours. See the
  round 2 calls below.

The implementors of the milestone made these calls on the same day. The
orchestrator accepted each one.

- The package tree, `@mokly/ui/layers-tree`:
  - Home and End move the tab stop to the first and the last row. Right on
    an open row moves into its first child. Left on a closed row, or on a row
    without rows, moves to its parent. Right on a row without rows and Left
    on a top row leave the key to the page. Reason: the WAI-ARIA tree
    pattern, and a long tree. Rejected: only the keys that the spec named,
    and a Right that does nothing on an open row. The section "Pointer And
    Keys" of `docs/protocol/mokly-viewer-layers.md` states the keys.
  - The tab stop is the row that the reader last moved to or pressed, else
    the marked row, else the first row. A new selection takes the tab stop
    back. Reason: Tab into the tree then lands on the selection. Rejected:
    always the first row.
    Note of 2026-12-09: the orchestrator's call on finding 301 of review
    round 2, below, adds that a new selection's row also takes the focus
    while a row holds it.
  - A new marked row scrolls into view inside the rows' region only, with one
    24px row of room above and below. Sideways, when the row's start is out
    of view, or less than 48px of it shows, the region puts the row's start
    at the 8px root inset. The same selection again does not scroll. Reason:
    "a selection scrolls its row's start into view". Rejected:
    `scrollIntoView`, which also moves the panel and the host page.
    Note of 2026-12-09: the implementor of the package tree made three calls
    in review round 1 of pull request #797, finding 1, D, which replace "The
    same selection again does not scroll" and the two calls below on a
    shrinking region:
    - The keep rule: after each change of the rows, and at each size change
      of the rows' region or the row list, the marked row comes into view
      with its 24px of room, when it is a new mark, once the region has a
      box, or when it stood in view. Kept: the region scrolls alone, the room
      at each step of a height transition, the start in view sideways, and no
      scroll when the row's place and the region's size did not change.
      Reason: one rule serves the first render with a mark, a mark made in a
      closed sheet, the element rows that join above the mark, and the
      shrinking sheet. Rejected: a waiting scroll for a new mark only, which
      leaves the joined rows, and a scroll at each render, which moves a
      region that the reader scrolled.
    - A reader's scroll is a `scroll` event whose offsets differ from the
      rule's own last scroll. It sets whether the row shows: its whole height,
      and its start sideways. A row that the reader scrolled away from stays
      where the reader left it. Reason: the event of the rule's own scroll can
      read the next height of a shrinking region. Rejected: every scroll
      event, which lost 1px of room in the sheet.
    - A disclosure that the reader makes keeps the region still at the next
      change of the rows, and the row keeps its place for later changes only
      if it still shows. Reason: the row that the reader pressed does not
      move.
  - When the rows' region shrinks, such as after a row press lowers the
    phone sheet, a marked row that stood in view stays in view with the 24px
    row of room. A row that the reader scrolled away from stays where it is.
    Reason: `design/canvas/layers/sheet` draws the marked row in view after
    the sheet lowers. The viewer's implementor made this call.
    Note of 2026-12-09: the keep rule, in the note under the call on a new
    marked row, replaced this call in review round 1 of pull request #797.
  - In the check round of the viewer's implementor: the marked row keeps its
    24px of room at each step of a region that shrinks, such as during the
    sheet's height transition. A marked row that stood in view without its
    full room, such as at the region's edge after the reader scrolled, also
    gets its room back when the region shrinks. Reason: one rule for each
    step of a height transition. Rejected: the room only where the row had it
    before, which loses it at the first step of a transition and left 17px
    below the row in the browser.
    Note of 2026-12-09: the keep rule, in the note under the call on a new
    marked row, replaced this call in review round 1 of pull request #797.
  - The share is a fraction of the split's height, and the host keeps it.
    The package measures the split and bounds the share: at least the head,
    three 24px rows, the region's 8px end, and the 1px hairline, and at most
    the split less 32px for the head of the Selection section. When the
    bounds cross, the upper bound wins. Reason: the starting share is a
    fraction, and only the package can measure the bounds. Rejected: a share
    in pixels, which does not follow the window, and bounds in the host.
  - Up and a drag up start from the drawn tree. Down and a drag down never
    lower the share, so a tree whose open rows need less keeps its share
    until the move passes it. Reason: the separator stands at the drawn
    tree's bottom, and a Down that lowered the share would shrink the tree
    later. Rejected: the share as the base of every move, and the drawn
    height as the base of every move.
  - The separator is named `Resize Layers`. Its value is the share in
    percent, such as `40 percent`, and its title is the catalogue
    separator's `Drag to resize. Use arrow keys for precise control.`
    Rejected: values in pixels.
    Note of 2026-12-09: the orchestrator's call on finding 303 of review
    round 2, below, replaced the range of 0 to 100 with the measured bounds.
  - The separator's focus draws the accent grip with its halo and a 2px
    accent line along the hairline, and a 2px `Highlight` outline in forced
    colours. Reason: the catalogue's separator draws an accent line along its
    edge.
  - Below 56.25rem, inside `InspectSplit`, the separator hides and the tree
    caps at 40% of the sheet's body, in the package's CSS. A tree outside the
    split, such as a library sample, keeps its separator. Reason: the viewer
    renders one tree for both layouts. Rejected: a host that removes the
    separator by layout.
  - The package draws the rows and the element-details line only while the
    usage is ready. Reason: the section "Head" of the Layers page.
  - An empty instance id or writer draws no quiet detail. Reason: the call of
    Milestone 21 that a missing record gives an empty name, and graceful
    handling.
  - The waiting line `Waiting for the component preview.` lives in the
    package, because the Layers model gives the waiting state without text.
    Rejected: a text prop, as the instance tree took.
  - `aria-selected` stands on component rows and element rows only, because
    a slot row selects nothing.
  - The grip keeps the mockups' horizontal pill of 32 × 3px, not the
    catalogue's vertical grip, so the mockups keep their look. Its resting
    colour is the control edge colour, with a contrast of 5.58:1 in the light
    scheme and 3.56:1 in the dark one.
  - The scrollbars of the rows' region and of the details take
    `--chrome-border-strong`, which has the values of the mockups'
    `--cv-line-strong` in both schemes.
    Note of 2026-12-09: the orchestrator's call on the scroll thumbs above,
    from review round 1 of pull request #797, replaced this call. Both thumbs
    take `--chrome-control-edge`.
  - `InspectSplit` fills its parent through a rule in the tree's stylesheet,
    so `PanelTabBody` and `FloatingPanel` need no change. Rejected: a new prop
    on `PanelTabBody`.
  - The picture of the separator in a static depiction takes the default
    pointer, as every package picture does.
- The design part `inspector/layers-tree`:
  - The labels of the compact frame picker stay in the design part, which
    passes them as the tree's frame label. Reason: the product names one
    frame. Rejected: a prop for several frames that only a static depiction
    uses.
  - The mockups' split stays their own markup: the part wraps the package
    tree in the mockups' own wrapper, which their Canvas sheet caps by their
    own share. Reason: the mockups' Inspect body and its sheet were outside
    the scope of the part. `plans/follow-ups/mockups-inspect-split-own-markup.md`
    asks after the merge whether they render `InspectSplit`.
- The labels and the nested focus:
  - A label's width is its drawn width, read after each commit. Until a label
    first draws, it takes 14px, the narrowest label, so the guess never
    keeps a needed move or give-way. Rejected: an estimate for each
    character, and a text measure that needs the package's font rule.
  - The name tag is read from the drawn selection. Rejected: a class
    selector, and constants copied from the selection's stylesheet. The fix
    round added the package reader `canvasSelectionNameTag`.
  - The move test uses the place before the shell's left clamp, and the
    give-way test uses the drawn place. Reason: the rule places a label at
    its box's edge, and the name tag covers what the reader sees. Rejected:
    one place for both tests.
  - A host's label layer reads the name tag again after each change of the
    shell's page while a host's presentation shows. Rejected: a stale
    give-way until the next scroll.
  - The sheet pan counts the labels when the label layer's depth mark names
    the selection: its frame, its kind, and its key or element, without its
    copy. An element counts the labels of the depth that it focuses.
    Rejected: a label that names the selected key, which fails once that
    label gives way; every drawn label; and elements that count none. This
    replaces the call of Milestone 18 that a nested instance counts none.
  - The siblings are the instances with a copy that the holding component's
    key holds, through slots too. The selected copy, or the copy that holds
    the element, gives the holder. Rejected: siblings by the holder's copy,
    which the keyed highlight cannot draw apart.
  - The focused instance keeps one label, at the first copy that shows a
    box, also when that copy stands under another holder.
  - A selected instance without a copy uses its first copy for the give-way,
    as the chosen copy rule gives.
  - After a press of a focused label that then gives way, focus moves to the
    right panel's selected tab, as after an Escape that ends the highlight.
    Rejected: focus that falls to the page body, a focused label that keeps
    its chip, and focus to Selection. The section "Highlight Components" of
    `docs/protocol/mokly-component-explorer.md` states it.
  - A focus change presents again through a new claim of the workspace, and
    only while the workspace's own claim is current. A host pick or a host
    highlight keeps its claim.
    Note of 2026-12-09: review round 1 of pull request #797 replaced this
    call, under the call of its implementor. Finding 101, A: every
    presentation of Highlight components, after a change of a frame's keys
    or of the frame sessions, runs under the claim that the switch took,
    with a local sequence number, so that a newer presentation supersedes an
    older one, the failure handler ignores a superseded run, and no new
    inspection operation starts. Reason: a row press under the highlight that
    moved the nested focus lost its page scroll, because the new claim
    aborted the scroll's operation. Rejected: a second scroll path for the
    row outside the controller's fence, and a scroll that waits for the
    presentation. Finding 103, F: the highlight presents again when the keys
    of a shown frame change, in place of a change of the focus object, so a
    move between two siblings of one holder presents nothing. Reason: the
    hand-made mark of the focus could keep the old depth, and no test caught
    it. Rejected: a test of the focus change alone.
  - The shell keeps its test of the frame's shown part.
    `plans/follow-ups/highlight-label-drops-off-stage-copy.md` stays open.
  - The outermost depth stays as built: the instances that the entry owns.
    An instance that the entry writes into a component's slot is nested by
    the holding rule, so its selection focuses the holder's depth.
- The marks over the scrim, in the fix round:
  - Every mask cuts the selection's marks out of its scrim through one shared
    mask function, so the marks stay in the frame and follow each pan and
    zoom. Rejected: the scrim inside each frame's overlay beneath the marks,
    which a host's layers cannot reach, and the selection above the mask,
    which moves the selection out of its frame.
  - The outline clears its ring, not its box, so the document inside the box
    keeps the highlight's look. Rejected: the whole box, which would undim a
    selected element that no highlighted instance holds.
  - A host's element highlight also leaves the marks clear, so one rule holds
    for every highlight's scrim.
  - The hover outline is not cleared, because the call names the selection's
    marks. Its name tag can still read dimmed over a scrim, which
    `plans/follow-ups/hover-tag-dims-under-highlight.md` records.
    Note of 2026-12-09: the orchestrator's call above on the hover outline's
    marks, from review round 1 of pull request #797, replaced this call.
    `plans/follow-ups/hover-tag-dims-under-highlight.md` builds it after the
    merge.
- The Inspect container:
  - A row under the pointer takes the place of the frame's hover, and a
    `geometry` event of the row's frame measures its outline again. Reason:
    the row still names the same layer while the pointer rests on it.
    Rejected: an outline that a `geometry` event ends, as on the frame.
  - The row's outline shows only while Inspect shows and during no host
    pick. A host's own instance highlight keeps it. Rejected: an outline in
    every tab.
  - The stored split is a share of the panel's body, to the thousandth, and
    any other stored value is a missing preference. Rejected: a height in
    pixels, which can pass a shorter window.
  - Only an interactive store moves the separator. Otherwise it is a
    picture, as the catalogue's separator is.
  - A frame without a mounted session waits while its plan holds a page, and
    is unavailable while it holds none. Rejected: the unavailable line for a
    moment before every first mount.
  - The open rows live in the container, which stays mounted with Inspect's
    hidden body, so a new entry's workspace starts at the default depth.
  - A row press whose page scroll rejects keeps the selection, and the pan
    goes on without the wait for the box.
  - A drag of the Layers separator marks no shell root. The separator holds
    the pointer, so the frames take no pointer during the drag.
- The shipped guides:
  - The "Components section" of
    `docs/guides/authoring/collections-and-tags.md` is the catalogue tree's
    section, so it stays.
  - The guide describes the count of the Layers head in words and quotes
    none of its lines, under the guide rule of Milestones 18 and 8.
  - Layers gets its own section, "Select in Layers", after "Select on a
    frame". Rejected: one longer section.
  - Only `docs/guides/catalogue/details.md` describes the nested focus,
    because the focus happens in Inspect only.
  - A slot row names "the entry or component that fills it", without the
    term "writer" or a quote.
  - The Selection bullet names "the component, the element or the frame that
    you selected", without "on the canvas". Rejected: "on the canvas or in
    Layers", because Layers selects no frame.
- The docs:
  - The rule on the marks over the scrim stands in the section "Highlight
    Masks And Bounds" of `docs/protocol/mokly-component-inspection-boundary.md`,
    which owns the masks.
  - The library inventory row and the data item of the Layers tree moved to
    `docs/protocol/mokly-design-component-library.md`, because the part now
    renders a package component, as every part of that page does.

The orchestrator of the Milestone 19 workspace made these calls on
2026-12-09, in review round 2 of pull request #797. Each settles an edge case
inside a recorded decision or call, under the process of 2026-12-05.

- Finding 301, D: while a row of the Layers tree holds the focus, a new
  selection's row takes the focus too, without a scroll of its own, because
  the keep rule scrolls it into view. A selection without a row, such as a
  cleared selection or a frame, leaves the focus on its row, and that row
  keeps the tab stop. The keys act on the tab stop, which is then always the
  focused row. Reason: the focus, the tab stop, the keys, and the keep rule's
  scroll stay on one row, so Enter never presses another row after an Escape
  that steps up or a canvas click. Rejected: keys that read the focused row
  while the tab stop moves away, under which Tab can stop inside the tree and
  the keep rule can scroll the focused row out of view; a focus that goes to
  the first row on a clear; a focused row that keeps the tab stop while the
  tree holds the focus; and `aria-activedescendant` on the tree. The section
  "Pointer And Keys" of `docs/protocol/mokly-viewer-layers.md` states it.
  `plans/follow-ups/widgets-key-from-stored-tab-stop.md` holds the wider fix,
  one roving tab stop for the package's widgets with one tab stop.
- Finding 302, A: the selected fill wins under the pointer. The hover rule of
  the Layers rows leaves out the marked row. Reason: a row that the reader
  just pressed must read as selected, as the catalogue tree's active row and
  the tag chip do. Rejected: a mixed fill of both states, which needs a new
  colour, a contrast check, and a mockup state. The section "Indent And
  Width" of `docs/protocol/mokly-viewer-layers-layout.md` states it.
  `plans/follow-ups/hover-fill-covers-selected-state.md` holds the wider fix,
  one shared hover rule that skips a selected, pressed, or current element.
- Finding 303, C: the separator's range is its measured bounds. The package
  measures them at the first render and at each size change of the split and
  the head, with a `ResizeObserver`. The range, Home, and End read that one
  state. The bounds round inward to whole percent, and the value is the share
  bounded into the range, so it stays inside it. Before the split has a box,
  the range is 0 to 100, and a move measures the bounds at once. Reason: a
  screen reader then hears a range that the keys reach. Rounding the value and
  the bounds apart let the value leave the range: a calculation over split
  heights from 300 to 1600px found 413 such cases after Home and 62 after End.
  Rejected: the fixed range of 0 to 100; a measured range with the value
  rounded apart; a value in pixels; and a place between the bounds as the
  value. The section "Place And Size" of
  `docs/protocol/mokly-viewer-layers-layout.md` states it. The rest, a bound
  on the drawn share, joins
  `plans/follow-ups/inspect-split-draws-outside-its-bounds.md`.
- Finding 304 (and its repeat 405): the tree writes its share at each render,
  as a percentage in `--mbk-layers-share`, from the host's share or else
  `STARTING_SHARE`, and the wide rule reads `var(--mbk-layers-share, none)`.
  Reason: the starting share then has one declaration, and the neutral
  fallback `none` repeats no script value, so the test "the design palettes
  declare every token that a @mokly/ui stylesheet reads" of
  `tests/design_appearance.test.ts` keeps its rule. Rejected: a fraction with
  a fallback of 1, which keeps a unitless formula; a wide rule with no
  fallback, which fails that test; a test that compares the two copies; the
  stylesheet as the source of the share, which the separator cannot read at
  its first render; and a change of the test's rule. The copied bound values
  `TREE_END` and `DETAILS_HEAD` join
  `plans/follow-ups/inspect-split-draws-outside-its-bounds.md`, and the same
  copy in other package parts is
  `plans/follow-ups/starting-values-in-script-and-css.md`.
- Finding 305 (and its repeat 402), C: the Layers model types its head, its
  usage line, its element-details status, and its rows' disclosure with the
  package's records `LayersTreeHead`, `LayersUsageLine`,
  `ElementDetailsStatus`, and `LayersDisclosure`, and deletes its own copies.
  Its interface that shared the name `LayersTree` with the package component
  becomes `LayersTreeModel`. Reason: each record that the model gives a
  package component has one declaration, in the package. Rejected: one
  declaration in `@mokly/model`; a type test that the copies stay equal;
  aliases in the model; a converter in the container; and the viewer's row
  and layer records built from the package's with `Extract`.
  `plans/follow-ups/viewer-copies-package-records.md` holds two older copies
  of the same class.
- Finding 401, D: one pure function of the registry and the frame plan gives
  the Layers model's sources. With a session, it gives the newest session's
  sources. Without one, it gives pending usage while the plan holds a page,
  else unavailable usage. The hook only subscribes. Reason: one rule in the
  model decides the head of a frame without a session, and a test without
  React reaches both cases. Rejected: the rule in the React hook, a boolean
  that the hook still computes, and two rules side by side. The example of
  a frame that holds no page in `docs/protocol/mokly-viewer-layers.md` names
  a removed variant's frame, which the canvas never plans;
  `plans/follow-ups/layers-page-names-unplanned-frame.md` corrects it.
- Finding 403, C: the explorer fixture's slot Action gets its own instance
  id, `slot`, and both specs that follow a Used by link check the exact
  marked row by its name. Reason: the deep-link spec had loosened its check to
  any Action, and two rows of the fixture shared the name `Action · action`.
  Rejected: the prefix check, a helper that checks a name that two rows
  share, the row's `aria-level`, and a data attribute with the instance key.
- Finding 502, D: the control rule of `docs/protocol/mokly-viewer-palette.md`
  covers each scroll thumb that the shell draws in its own colour, and a
  scroller that keeps the browser's own scrollbar is outside the rule. The
  follow-up items that quoted the rule say the same. Reason: WCAG's non-text
  contrast leaves out a component whose look the browser sets, and the final
  call of finding 201 of round 1 keeps the other scrollers on the browser's
  scrollbar. Rejected: a theme thumb on every scroller now, which changes the
  look of every scroller; the base sentence without the thumb, which loses
  the clearer requirement; and the browser's scrollbar for the Layers regions
  too. The Props checkbox's native outline, which the rule also does not
  match, is `plans/follow-ups/palette-rule-misses-native-checkbox.md`.

The viewer's implementor made this call in the same round. The orchestrator
accepted it.

- Finding 403: the first spec that follows a Used by link of the explorer
  fixture expects the footer Action, `Finish`, in Selection and the marked
  row `Action · footer`, not the slot's Action. Reason: a Used by row's link
  names the first instance of the catalogue's list, whose order follows the
  instance keys, so the slot's new key `slot` moved it after `footer`; the
  order is deterministic, and the spec keeps its meaning, a Used by link that
  selects a real screen instance whose row the tree marks by its exact name.
  The implementor recorded no rejected option.

### Design calls of Milestone 12

The W-440 orchestrator made these calls on 2026-12-09, during the review of
the complete branch.

- The test of the element maps of a catalogue with two parts, from
  `crates/mokly-cli/tests/changes_part_element_maps_tests.rs`, runs in the
  CLI tests, as a module of the `changes_build_tests` test binary. Reason:
  `mokly-static` takes no part input, so a static test cannot build the
  renderer and the render keys of a part. The round 5 review moved the test
  there from its own test binary, as the call of Milestone 29 for the
  Windows CLI test says.
- After the merges of `main` of 2026-12-09, this branch re-anchored the line
  pointers that the merges moved, in its own lines and in the lines that the
  merges brought. The older line pointers of `main` that this branch moves,
  272 in 107 documents, stay as they are. Reason: the open class item
  `plans/follow-ups/follow-up-line-references-drift.md` records them, with
  the method that lists them.
- `plans/follow-ups/windows-base-names-bypass-the-walk.md` and the status
  lines of `docs/protocol/mokly-paths.md` and
  `docs/protocol/mokly-root-discovery.md` name the base folder of a part,
  which #789 added. Reason: `parts[].dir` takes the same directory check as
  `roots[].dir`, so it fails on Windows in the same way.
- `plans/follow-ups/preview-store-keeps-uncharged-bytes.md` names only Serve
  without `--host-origin`. Reason: #783 gave the documents of Serve with a
  host origin their own buffer, which owns no artifact.
- `plans/follow-ups/hosted-probe-rejection-keeps-ready-usage.md` lists the
  element map route of Serve among the writers of usage. Reason: the route
  renders through `GraphDocuments::render` and runs no probe check, so the
  fix of that item after the merge must cover it too.
- Design call (2026-12-09), round 6 of the review: commit `1327763c2`, the
  fix of round 5, moved the element map rules that the frame and the viewer
  both apply into `packages/model/src/catalogue/element_map.ts`. The file
  holds the element limit `MAX_ELEMENT_COUNT`, the tag digest `tagDigest`,
  the checksum step `extendTagChecksum` with its start value
  `FNV1A_OFFSET_BASIS`, and the region key form `isRegionKey`. The root entry
  of `@mokly/model` exports the five names. The checksum of the probe and its
  element number checks import the checksum steps and the limit. The map
  reader of the viewer imports all five. Reason: one home for each element map
  rule that the frame and the viewer apply, under the decision of the section
  "Package Boundary" of `docs/protocol/mokly-model-package.md`. This replaces
  the call in the first TODO of Milestone 7: "The model package keeps only the
  generated map types, because it holds only the rules that the frame package
  and the viewer share."
- Design call (2026-12-09), round 6 of the review: a correction of the
  dependency record of the `serde_json` feature `float_roundtrip`, the record
  of 2026-12-09 below the TODO of item 111 in Milestone 25. It replaces two
  labels of that record:
  - **Dependency:** `serde_json`, a crate, with the range `^1.0.154` of
    `crates/mokly-model/Cargo.toml`, where the manifest says `1.0.154`. The
    workspace `Cargo.lock` holds 1.0.157 since commit `45632e917` of #751, of
    2026-12-07. The change turns on its feature `float_roundtrip` in
    `mokly-model`.
  - **Signals:** checked on crates.io and in the RustSec advisory database on
    2026-12-09. The latest release is 1.0.157, of 2026-12-07, and the lock
    holds it. The last commit of `serde-rs/json`, `fb0e0849a`, is of
    2026-12-07. David Tolnay and the publish team of `serde-rs` own the crate.
    It has about 1.79 billion downloads, and about 509 million in the last 90
    days. RustSec has three advisories for `serde_json`. RUSTSEC-2026-0649: a
    `RawValue` read from a `Map` skips the JSON check. RUSTSEC-2026-0650: a
    `Value` parse of a crafted `RawValue` input can overflow the stack. Both
    have a fix in 1.0.157. RUSTSEC-2026-0659: a map with a `bool` key can give
    an error message that is not UTF-8. It has a fix in 1.0.156. All three
    affect 1.0.154, and none affects 1.0.157. #751 moved the lock from
    1.0.154 to 1.0.157 for the first two. The repository suite of the gate
    audits the lock with `npm run dependencies:check:rust`
    (`xtask/src/check/commands.rs:127` and
    `scripts/verification/rust-audit.mjs`). The feature adds no package.

  The six other labels stay, because they hold in 1.0.157. The float parse of
  the default path and of the `float_roundtrip` path is the same in both
  releases. The manifest of 1.0.157 has `float_roundtrip = []`, the same
  sentence on the 2x cost, and `MIT OR Apache-2.0`. Reason: the record copied
  1.0.154 from the round 5 check of its finding, which read the 1.0.154
  source in the Cargo registry, but #751 had moved the lock to 1.0.157 on
  2026-12-07. Its Signals label also gave none of the signals of the
  template. The record sits below a checked TODO of a completed milestone,
  which is history, so this call corrects it here, and the words of the
  record stay.

- Design call (2026-12-09), fix round of review round 5: the value
  `"browse"` of the public `PanelTab` type of `@mokly/ui/panel-tabs` is a
  break. The `BREAKING CHANGE:` footer of the pull request names it, and
  `docs/guides/start/upgrade.md` gives it one sentence. Reason: the fix of
  finding 501 with option D lists every break of the published packages,
  and a TypeScript host that handles every tab value, such as a `Record` of
  each tab or a `switch` with a `never` check, must handle `"browse"`. This
  replaces the call of Milestone 18: "`docs/guides/start/upgrade.md` gets no
  note for the value `browse` of the public `PanelTab` and `CanvasDockTab`
  types." The part of that call on `CanvasDockTab` stays, because a host
  only passes that type in `tab`, so its new value breaks no host.
- Design call (2026-12-09), fix round of review round 5: the
  `BREAKING CHANGE:` footer of this pull request also names the two breaks
  of #789, a root `storybook` field and the setting `vite` that now fail,
  marked as #789's. #789's squash has no `!` and no `BREAKING CHANGE:`
  footer, and this pull request opens the next release. Reason: the release
  notes then name every break that the release brings. Rejected: a footer
  with the breaks of this branch only, because the release notes would then
  miss two breaks that `docs/guides/start/upgrade.md` gives.
  - Note of 2026-12-09: the call below replaced this call.
- Design call (2026-12-09), after the release of 0.27.0: the
  `BREAKING CHANGE:` footer of this pull request names only the breaks of
  this branch, and not the two breaks of #789. It replaces the call above.
  Reason: `main` released 0.27.0 on 2026-12-09 at 11:09 UTC with #789
  inside it, so those breaks belong to 0.27.0, and the footer of this
  branch reaches the next release, where it would date them wrongly. The
  release notes of 0.27.0 list #789 as a feature without its breaks; the
  orchestrator tells Cal, who can edit them on GitHub, and
  `plans/follow-ups/breaking-changes-recorded-only-at-branch-end.md`
  records the case. Rejected: the two lines in this footer, because they
  name breaks of an earlier release as breaks of the next one.
- Design call (2026-12-09), fix round of review round 6, finding 1202 with
  option D: the TODO "Open the pull request" gives the squash message as a
  fixed form. The footer is one block directly after the title, the first
  paragraph of the squash body: a `BREAKING CHANGE:` marker line with a lead
  sentence, one `- ` line for each break, wrapped lines with two spaces of
  indent, and no blank line. Its lines name a version range in place of one
  release, such as an earlier `@mokly/viewer`, and they name no plan item
  or decision. Cal's answer of 2026-12-09 on the merge moves above the
  block, in the TODO's own text, with the same words. Reason: Release
  Please reads at most about the first 64 KiB of a commit message through
  the GitHub GraphQL API, and the squash body with the default commit list
  of this branch has 407,091 bytes. The footer of #488 stood at byte
  257,123 of its 305,894 bytes, and it missed the 0.22.0 notes. Release
  Please also ends its note at the first blank line after the marker. The
  release notes name no plan item, and a release number went stale when
  0.27.0 shipped with frame wire version 5. This replaces the sentence of
  the fix of finding 501, "The footer is the last paragraph of the squash
  body." Rejected: the footer as the last paragraph, because the API cuts a
  long body before it; and one footer for each break, because Release
  Please keeps one note for each commit.

### Size and cost

- On 2026-11-30, the example catalogue had 710 screen and component views,
  with a median of 222 body elements and at most 786. Their maps, without
  source locations, were about 4.6 MB raw and 1.1 MB with gzip. The
  measurement is in `.context/json-views/element-counts.json`.
- On 2026-12-03, the strict example build at commit `81d4e1730` had 920
  screen and component views. It wrote one element map for each view. The
  median map holds 261 body elements. The largest holds 880. The measurement
  is in `.context/element-inspection/element-counts-2026-12-03.txt`.
- Building a map walks the normalized tree of its view once. Milestone 3
  measures the cost on the example and on the large fixture against the
  budgets of `docs/protocol/mokly-timings.md`.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw element selection in the design catalogue, in both viewports, with the
second click that decision 2 chose. The page `design/canvas/inspect` already
renders five screens, so the element states go to a new Canvas page. Then
update the cloud mockups that draw the private comparison overlay, which
decision 6 removes.

- [x] Add the Canvas page `design/canvas/elements` with its `_folder.json`
      and entry module, beside `design/canvas/inspect`. Add its screens to the
      frozen inventories `tests/fixtures/design/inventory.json` and
      `tests/fixtures/design-library/browser-inventory.json`.
- [x] Draw an element selected inside a selected component on Mobile · Light,
      with Inspect open at the Selection section. Draw the outline, the
      handles, the name tag, the size tag, and the padding redline.
- [x] Draw the Selection section of an element:
  - [x] the path from the owning component, and the tag, `id`, and classes;
  - [x] the source location of an HTML element, and the owner's source for a
        React element;
  - [x] the size and the box model.
- [x] Draw the hover outline of the element that the next click selects,
      inside a selected component, and an element selected by a first
      click outside every component.
- [x] Draw the keyboard path of the Selection section: the path buttons and
      the child element buttons.
- [x] Draw a frame whose element details are not available, with component
      inspection still working.
- [x] Draw the compact layout's pill for a selected element.
- [x] Extend the shared design parts `examples/basic/specs/design/canvas/parts/selection.tsx`
      and `examples/basic/specs/design/canvas/parts/inspect_selection.tsx`,
      with their styles under `examples/basic/design-library`.
- [x] Run the mockup check named in `AGENTS.md`. Smoke-test the changed pages
      through `npm run dev`.
- [x] Update the cloud mockups that draw a private comparison as blocked, so
      that a private comparison draws as a public one does:
  - [x] `ComparisonOverlay` in
        `docs/mockups/src/screens/product/viewer/published-slots.tsx`, and
        `comparisonBlocked` in
        `docs/mockups/src/screens/product/viewer/screen.tsx` and
        `docs/mockups/src/screens/product/viewer/published-viewer.tsx`;
  - [x] `ViewerStandaloneComparisonScreen` in
        `docs/mockups/src/screens/product/viewer/standalone-screen.tsx`, and
        the `comparison` state of
        `docs/mockups/src/entries/product/viewer/standalone/catalogue.mockup.tsx`;
  - [x] their tests in `docs/mockups/src/_tests_/folio.test.ts` and
        `docs/mockups/src/_tests_/viewer-recovery.spec.ts`, under the removal
        rule of the `testing` skill.
- [x] Run the cloud mockup check that `docs/mockups/README.md` gives.
- [x] Update the READMEs and guides next to the changed mockups:
      `examples/basic/design-library/README.md`, `docs/mockups/README.md`,
      and `docs/mockups/composition.md`.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

Evidence: `.context/element-inspection/milestone-1/report.md` and the
screenshots beside it.

## Milestone 2: Documentation and protocol

Depends on: 1

Write the requirements and the decisions in force for the work below. Each
new or changed page whose behaviour is not built yet starts with a status line
that links the milestone that builds it.

- [x] Add `docs/protocol/mokly-element-map.md`: the map format and version,
      the element numbers, the route in Serve and the static build, and the
      fetch rules.
- [x] Add `docs/protocol/mokly-frame-elements.md`: the element methods of a
      mounted frame, the runtime check, the boxes and box model of an
      element, and their errors. Link it from `docs/protocol/mokly-frame-adapter.md`,
      which is at the 250-line cap.
- [x] Add the version 5 section to `docs/protocol/mokly-frame-probe-wire.md`.
      Update `docs/protocol/mokly-frame-probe.md` and
      `docs/protocol/mokly-export-browser.md` with the element rules and the
      budget rule of decision 4: the budget follows the measured size,
      rounded up to the next 256 bytes.
- [x] Add `docs/protocol/mokly-viewer-element-selection.md`: the clicks of
      decision 2 with the keyboard path, the element events, the element
      pick, element markers, element highlight, and scroll to an element.
      Link it from
      `docs/protocol/mokly-viewer-selection.md`, which is near the cap, from
      `docs/protocol/mokly-viewer-selection-canvas.md`, and from
      `docs/protocol/mokly-viewer-markers.md`.
- [x] Update `docs/protocol/mokly-component-inspector-design.md` with the
      element Selection section, the Elements row, the hint "Click an
      element on a frame to inspect it.", and the new artboards.
- [x] Update the pages that describe the changed mockups:
      `docs/protocol/mokly-shell-canvas-inventory.md` (the table and its
      counts), `docs/protocol/mokly-design-component-library-canvas.md`
      (the element kind and the hover form of the Selection part), and
      `docs/protocol/mokly-shell-design-catalogue.md` (Invoice is an HTML
      screen).
- [x] Update the cloud pages that name the removed private comparison
      drawings or the overlay: `docs/protocol/cloud/product-mockups-viewer.md`,
      `docs/protocol/cloud/mockup-tooling.md`, and
      `docs/protocol/cloud/viewer-chrome.md`.
- [x] Add `docs/protocol/mokly-element-references.md`: the element
      reference, the region table, the text digest, the alignment of two
      maps with its results, its integer weights and thresholds, and the
      alignment crate as its one implementation.
- [x] Update `docs/protocol/mokly-viewer-api.md` with the element types and
      the host transport.
- [x] Update the credential rules of `docs/protocol/mokly-shell-fences.md`
      and `docs/protocol/mokly-export-delivery.md` for the host transport.
- [x] Update `docs/protocol/mokly-artifact-paths.md`,
      `docs/protocol/mokly-shell-delivery.md`, `docs/protocol/mokly-export.md`,
      and `docs/protocol/mokly-component-controls.md` with the map route.
- [x] Update `docs/protocol/mokly-format-versions.md` with element map 1 and
      wire 5.
- [x] Update `docs/protocol/cloud/mokly-artifact-compatibility.md` with the
      map paths, the host transport, and the alignment crate as a
      documented export. Update `docs/protocol/cloud/catalogue-hosting.md`
      and `docs/ops/mokly-release-cutover.md`.
- [x] Narrow the private artifact limit of `docs/protocol/cloud/viewer.md`
      to the web fonts of comparison documents, and remove its overlay rule.
      Update the sources of `docs/protocol/cloud/viewer-host.md` with the
      transport.
- [x] Update the follow-up items that name the private artifact limit or its
      cause, in the same commit as the cloud doc edits:
  - [x] narrow
        `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`
        to its blocked-cookie question, with decision 6 and its date;
  - [x] link the transport from
        `plans/follow-ups/private-frames-break-after-cookie-expiry.md` and
        `plans/follow-ups/viewer-credential-rule.md`;
  - [x] note decision 6 in
        `plans/follow-ups/private-comparison-overlay-blocks-current.md`,
        which Milestone 11 deletes.
- [x] Update the data flow and the crate table of
      `docs/architecture/rust-core.md` with the maps and the
      `mokly-element-match` crate, and split it if it passes 250 lines.
- [x] Add the new pages to `docs/protocol/README.md`.
- [x] Write the map content rules that decision 9 settles in
      `docs/protocol/mokly-element-map.md`, section "Reads", and in
      `docs/protocol/mokly-viewer.md` and
      `docs/protocol/mokly-element-references.md` when its option needs
      them.
      Branch: `calummoore/element-inspection-core-answers-m13-3bea`.

Evidence: `.context/element-inspection/milestone-2/`, with the design calls
of the docs in `design-calls.md` and the follow-up item checks.

## Milestone 3: Element maps in the core

Depends on: 2

Build the map of each screen and component view from the normalized composed
tree, and keep it with its document. Nothing delivers it yet.

- [x] Add the element map type to `crates/mokly-model`, regenerate the
      TypeScript types with `cargo xtask generate-types`, and check them with
      `cargo xtask check-generated-types`.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Build the rows after `normalization::composed` in
      `crates/mokly-graph/src/rendering.rs`, under the numbering rules: tag,
      namespace, parent, owner region from the region annotations, `id`,
      `class`, and `Element.source`.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
  - [x] Skip `template` content and `noscript` content.
        Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
  - [x] Leave out the map of a view with more than 1,000,000 elements.
        Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Compute the element count and the tag checksum.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Add the 32-bit digest of each element's own text to its row, and the
      region table to the map, as decision 3 needs.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Keep the map in the document's `Artifact`
      (`crates/mokly-graph/src/cache.rs:20`) and in the render store entry,
      and raise the render store entry version.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Add tests for the numbering rules, the owner regions, HTML and React
      sources, saved slots, foster-parented content, and repeated
      placements.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Measure the cost on the example and with `npm run benchmark:large`.
      Save the numbers under `.context/element-inspection/`.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.

Evidence: `.context/element-inspection/milestone-3/measurements.md` and
`.context/element-inspection/milestone-3/test-evidence.md`.

## Milestone 4: Map delivery

Depends on: 3

Serve, `build`, and `publish` deliver the maps, and the cloud fixtures follow.

- [x] Add the map route helper to `crates/mokly-model/src/routes.rs`.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Answer `mokly-viewer/elements/<documentKey>.json` in Serve, beside the
      route dispatch of `crates/mokly-server/src/application.rs`, with
      rendering on request and 404 for unknown keys.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Write the maps in the static build, beside the documents in
      `crates/mokly-static/src/assembly.rs`, with the ownership inventory
      and the deployment identity.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Carry the map of a control preview with its usage.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Regenerate the cloud contract fixtures with `cargo xtask mokly-fixtures`,
      and commit them.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Add tests for the routes and the static output.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.

Evidence: `.context/element-inspection/milestone-4/`.

## Milestone 5: Same-origin element inspection

Depends on: 2

Add element support to the shared event runtime and to `sameOriginAdapter`.
Serve and the static build use this adapter.

- [x] Add the element methods to the `MountedFrame` interface in
      `packages/frame/src/frame_adapter.ts` as optional methods, so a custom
      adapter can omit them.
- [x] Find and number the element under the pointer in the shared runtime,
      beside the instance hit test in `packages/frame/src/probe/runtime.ts`.
- [x] Measure an element's boxes and box model, and scroll it into view, with
      the clipping rules of `packages/frame/src/probe/clipping.ts`.
- [x] Add the runtime check: the element count and the tag checksum.
- [x] Take the target of a click without a pointer position, and ignore a
      right-button `auxclick`, for instances and elements alike.
- [x] Add frame tests and a browser spec with the same-origin adapter.

Evidence: `.context/element-inspection/checks/m5-orchestrator.log` and
`.context/element-inspection/m5-serve-result.json`.

## Milestone 6: Frame probe element messages

Depends on: 5, 14

Carry the element messages across origins. The frame's Inspect state of
decision 20 is Milestone 20, so that this milestone does not wait for
decisions 13 to 22.

Design call (2026-12-02): pull request #642 on `main` took wire version 5
for the canvas pan over inactive frames, and keeps a version 4 session for a
page that an earlier Mokly built. The element messages go into the first wire
version that no release has shipped when the pull request of this plan
merges into `main`: version 5 while no release has shipped it, else
version 6. The adapter keeps every earlier session that the wire page keeps,
and such a session gets no element inspection, as a version 4 session gets
no plain-wheel pan. On 2026-12-02 the orchestrator changed "when this
milestone merges" to the merge into `main`, because a release ships only
from `main`. Milestone 12 checks the latest release before that pull
request.

The latest release was 0.24.0 when this milestone was built, so it used
version 5. In a version 4 session, the mount omits all five element methods
and keeps component inspection. Its hover and click events omit `element`.
Each click has an instance key.

On 2026-12-02 at 20:30 UTC, the tag of release 0.25.0 took wire version 5
without the element messages. Its npm publish failed in Release run
46964053526, and a retry ships the same tag, so the orchestrator counts the
tag as the release. So under the design call above, the element messages
move to version 6, and a version 5 session keeps component inspection
without element inspection, as a version 4 session does. This also fixes
review item 102 for pages from before this milestone: Mokly Cloud stores
pages that the CLI of `main` published with a version 5 probe that has no
element messages. Item 102 keeps its wider question open with Cal: how a
later change of host messages in one release window avoids the same
problem.

The version and compatibility rules here supersede the earlier version 5
design in "Frames" and the design calls of Milestone 2.

- [x] Add the element requests and events to `packages/frame/src/probe/schema.ts`
      and `packages/frame/src/probe/values.ts`, in the wire version of the
      design call above. Keep the earlier sessions of
      `docs/protocol/mokly-frame-probe-wire.md`, section "Earlier Probes".
- [x] Add the element requests and events to the probe and to
      `postMessageAdapter`, with the element pick rule and the measurement
      of a list of elements.
- [x] Raise the budget in `packages/frame/tests/probe_budget.test.ts` to the
      measured size of the built probe, rounded up to the next 256 bytes, as
      decision 4 chose. Add new private names to
      `packages/frame/scripts/probe-pool.mjs`.
- [x] Remove the repeated size check from `tests/probe_inert.test.ts` under
      the removal rule of the `testing` skill, because
      `packages/frame/tests/probe_budget.test.ts` covers it.
- [x] Update the frame tests and the browser specs for the new messages and
      for each kept earlier session.
- [x] Update the follow-up items that name the latest wire version, such as
      step 4 of `plans/follow-ups/probe-nested-range-candidate-search.md`,
      and the items that name the size check of `tests/probe_inert.test.ts`
      as a budget check.
- [x] Update the version 5 section of `docs/guides/start/upgrade.md` with
      the `external docs implementor`. Update the frame upgrade in
      `docs/ops/mokly-release-cutover.md`.
- [x] Name the wire version of the element messages in
      `docs/protocol/mokly-frame-probe-wire.md`,
      `docs/protocol/mokly-format-versions.md`, and
      `docs/protocol/cloud/mokly-artifact-compatibility.md`. Remove the
      status-line parts that link this milestone from those pages and from
      `mokly-frame-probe.md`, `mokly-frame-adapter.md`, and
      `mokly-frame-elements.md` under `docs/protocol`.
- [x] Regenerate the cloud contract fixtures, which hold the probe bytes.
- [x] Move the element messages to wire version 6, because the tag of
      release 0.25.0 holds version 5 without them. The adapter sends the version 6
      `hello` first, and it keeps version 5 as an earlier session without
      the element methods, beside versions 4 and 3. Add the section "Wire
      Protocol v6" and the version 5 session to
      `docs/protocol/mokly-frame-probe-wire.md`, and update
      `docs/protocol/mokly-frame-elements.md`,
      `docs/protocol/mokly-format-versions.md`, and
      `docs/protocol/cloud/mokly-artifact-compatibility.md`. Add the section
      "Upgrade to frame wire version 6" to `docs/guides/start/upgrade.md`
      with the `external docs implementor`, and check
      `docs/ops/mokly-release-cutover.md`. Update the frame tests, the
      browser specs, and the follow-up items that name version 5 for the
      element messages. Raise the probe budget under decision 4 if the probe
      grows, and regenerate the cloud contract fixtures.

Evidence: `.context/element-inspection/m6/` holds `build.log`, `fixtures.log`,
`fixtures-check.log`, `probe-bytes.log`, `budget-overflow.log`, `item-91-green.log`,
`typecheck-final.log`, `lint.log`, `format.log`, `fetch.log`, `source-length.log`,
`markdown-links.log`, `frame-node.log`, `node-repeat.log`, `browser-regressions.log`,
and `browser-repeat.log`.

Wire version 6 evidence is in `.context/element-inspection/m6/wire-v6/checks.txt`.

## Milestone 7: Element selection in the viewer

Depends on: 4, 6, 10, 13, 22, 25, 27, 28

Load the maps, hold an element selection, and add the host features. This
milestone has no visible UI. The Layers model and the rules of decisions 16
and 17 are Milestone 21. The map reader runs the shared corpus of
Milestone 13. Milestone 22 first changes the frame rules that this milestone
uses: the element events, the list delivery, and the settle rules. Under Cal's
answers of 2026-12-04, Milestone 25 first changes the map format and its
rules, and the map reader follows them. Milestone 27 first states the control
render map in the pages, so this milestone narrows their status lines. It also
builds Cal's later answers of 2026-12-04 to items 137, 139, and 140, the rule
of item 141 in the canvas selection, and the runtime check again of item 130,
as their TODOs below say. Under Cal's answer A of 2026-12-05 to item 147, it
also checks a frame whose page changed while no check was due.

- [x] Add the map path and the map reader, with its version gate and the
      content check of decision 9's E, beside the index and detail readers
      in `packages/viewer/src/catalogue`. The model package keeps only the
      generated map types, because it holds only the rules that the frame
      package and the viewer share. The reader follows the format and the
      rules of Milestone 25. It passes the shared corpus with the result that
      Milestone 25 records for each case. The format and the rules are these:
      Note of 2026-12-09: the call on the element map rules in
      [Design calls of Milestone 12](#design-calls-of-milestone-12) replaced
      the sentence on the model package.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] the tag checksum of one fixed-width digest for each distinct tag
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] the region table without a placement, and the place of each region
        that holds no element
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] the key form, the owner order, and the root position
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] the portable integer rule
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Load a frame's map, and run the runtime check, when the frame first
      shows in Inspect, before the first element click. Cal chose option A
      of review finding 95 on 2026-12-03: a frame names an element only
      after a runtime check passes. In another tab, load the map on the
      frame's first element interaction: an element pick, an element
      marker, an element highlight, or a scroll to an element. Cal's answers
      of 2026-12-04 to items 130, 139, and 140 add more moments for the read
      and the check, as their TODOs below say. Read it through the host
      transport when the host gives one, and keep it per document key. A
      control preview has no document key, so its map has a path of its own
      under Cal's answer to item 137, as its TODO below says. Change the read
      rules of `docs/protocol/mokly-element-map.md`, section "Reads", and
      `docs/protocol/mokly-viewer-element-selection.md`, section "Maps", to
      match.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Send the map's count and checksum to the adapter, and handle a failed
      runtime check.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Add the element selection to the reducer in
      `packages/viewer/src/shell/canvas_selection.ts`, with its clearing
      rules.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Add `ElementRef`, the element hover and click events, and the element
      pick to `packages/viewer/src/host/types.ts` and the host bridge.
      When an element or instance request rejects with a usage or marker
      error during an element pick, the host ends its pick too.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Add element markers, element highlight, and scroll to an element,
      beside their instance forms in `packages/viewer/src/shell/frame_markers.ts`
      and `packages/viewer/src/shell/frame_inspection_controller.ts`.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Accept an `ElementRef` only on a mounted frame of its document key, for
      markers, highlights, and scrolls.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Keep a control render's element map as a file of its preview bundle in
      Serve, remove `elements` from the control render response, and read the
      map from the bundle under the load rule above. Cal's answer E of
      2026-12-04 to item 137 gives that file its path, as the TODO of item 137
      below says. Under Cal's answer B of 2026-12-04 to
      [`plans/follow-ups/protocol-pages-lag-recorded-calls.md`](https://github.com/mokly-ai/mokly/blob/f44456779a6728269a41c26433df633c8d2a1d86/plans/follow-ups/protocol-pages-lag-recorded-calls.md),
      which #705 and Firna-AI/skills#117 resolved on 2026-12-04, Milestone 27
      states this delivery in three pages. They are the controls contract,
      the routes page `docs/protocol/mokly-element-map-routes.md`, and the new
      page `docs/protocol/mokly-component-control-requests.md`, whose memory
      budget counts the map file. Each page has a status line that links this
      milestone. Remove those parts of the status lines. The sentence "A
      successful control render carries the map of its temporary document
      with the usage." of `crates/mokly-server/README.md`, section "What This
      Crate Does", still describes the map in the response. Change it with
      the code.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Apply option B of item 130,
      [`plans/follow-ups/page-change-after-check-stops-element-clicks.md`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/page-change-after-check-stops-element-clicks.md), in
      the viewer. Run the runtime check of a frame again after each
      `geometry` event of that frame while it shows in Inspect. Until a check
      passes again, the frame is a frame without element details, and
      Inspect shows the line "Element details aren’t available for this
      frame." The sections "Selected Element" and "Maps" of
      `docs/protocol/mokly-viewer-element-selection.md` state the rule. No
      frame message changes, and each `geometry` event of such a frame costs
      one check request. Milestone 21 builds the Layers part and deletes the
      item.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Add a viewer test in which a page change after a passed check fails
        the next check, and a later check passes. The frame loses its element
        details at the failed check, and it gets them back at the passed one.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Apply option E of item 137,
      [the item `control-preview-map-has-no-address.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/control-preview-map-has-no-address.md), with the path
      of its option A. A control preview's map lives at one path under its
      render id, outside the `static/` prefix of the bundle's other files:
      `/mokly-viewer/components/renders/{render-id}/elements.json`. One
      definition of the frame's map serves every rule. For a saved view, it
      is the map of its document key. For a control preview, it is the map
      at that path, which the viewer keeps while that preview shows. The
      routes page `docs/protocol/mokly-element-map-routes.md` states the path.
      The section "Rendering Boundary" of the controls contract
      `docs/protocol/mokly-component-controls.md` states the delivery of the
      file and links the routes page for the path. Milestone 25 wrote the
      definition in the section "Reads" of
      `docs/protocol/mokly-element-map.md`.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Serve the map file of a preview bundle at that path, in
        `crates/mokly-server/src/preview_route.rs` and `get` of
        `crates/mokly-server/src/preview.rs`. No bundle file can take the
        path, because every file of a bundle has a path under `static/`.
        Serve answers 404 when the bundle has no map file, and 410 when the
        bundle has expired.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] In the viewer, read and keep a preview's map by that URL, and keep a
        404 or a 410 answer for the render, because neither changes for one
        render. `stageDocumentKey` of
        `packages/viewer/src/shell/stage_sources.ts` gives a preview no
        document key, so the viewer takes the path from the render id.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Add a Serve test for the map, the 404, and the 410 at that path, and
        a viewer test in which a preview frame reads its map there.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Apply option C of item 139,
      [the item `host-hover-names-no-element-outside-inspect.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/host-hover-names-no-element-outside-inspect.md). While
      a host listens to hover or click, through `onInstanceHover` or
      `onInstanceClick` of `packages/viewer/src/host/types.ts`, read the map
      and run the runtime check of each frame that shows, in every tab. Hover
      and click events then carry `element` in every tab, as the design call
      of 2026-12-02 in "The host features of decision 5" says. The cost is
      one map read for each shown document key, and one check for each
      mount, while such a host listens, also when it uses no element. The
      section "Maps" of `docs/protocol/mokly-viewer-element-selection.md` and
      the section "Events" of
      `docs/protocol/mokly-viewer-element-host-features.md` state the rule,
      and `docs/protocol/cloud/catalogue-hosting.md` links the read rule.
      Milestone 25 wrote the read moment in the section "Reads" of
      `docs/protocol/mokly-element-map.md`.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Add a viewer test with a test host that listens to hover, such as
        the host of `packages/viewer/tests/browser_entry.tsx`. In the Browse
        tab, a frame reads its map, and its hover events carry `element`
        after its check passes.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Apply option C of item 140,
      [the item `element-pick-swallows-clicks-after-page-change.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/element-pick-swallows-clicks-after-page-change.md).
      While an element pick is active, run the runtime check of a frame again
      after each `geometry` event of that frame. A failed check ends the pick
      once with `reason: "evidence"`, under the rule that already ends a pick
      after a failed check. The section "Element Pick" of
      `docs/protocol/mokly-viewer-element-host-features.md` states the rule.
      No frame message changes, and each `geometry` event during a pick costs
      one check request. The TODO of item 130 runs the same check in Inspect.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Add a viewer test in which a page change during an element pick
        fails the check. The pick ends once, with `evidence`.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Apply option A of item 147,
      [the item `page-change-outside-inspect-skips-check.md` at commit `a7de1e979`](https://github.com/mokly-ai/mokly/blob/a7de1e9793026f55f151848aa407cfa9dd13f9b6/plans/follow-ups/page-change-outside-inspect-skips-check.md), which
      Cal chose on 2026-12-05. With the checks of items 130 and 140, the
      viewer also runs the runtime check of a frame when the frame shows in
      Inspect again, and before an element pick starts, if a `geometry`
      event of that frame came after its last check. The viewer keeps one
      flag for each frame, which it sets at each `geometry` event that it
      gets in every tab, and each such moment costs one check request. A
      failed check makes the frame a frame without element details, which
      offers no element to pick. No frame message changes.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Build the flag and the two check moments in the element controller
        of the viewer, and add a viewer test. A `geometry` event outside
        Inspect, after a passed check, gives one check when the frame shows
        in Inspect again, and one check before an element pick starts on the
        frame. Without such an event, neither moment sends a check request.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] State the rule in the section "Maps" of
        `docs/protocol/mokly-viewer-element-selection.md` and in the section
        "Element Pick" of
        `docs/protocol/mokly-viewer-element-host-features.md`.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Apply option A of item 141,
      `plans/follow-ups/second-click-on-instance-text-leaves-it.md`. A click
      selects the element under the pointer only when the component that
      decides the click holds that element. Otherwise the selection stays.
      The rule covers both conditions of decision 2's later click: a selected
      component, and the holding component of a selected element. A click on
      a nested component inside the selected component still selects that
      component, because the innermost component still decides each click.
      The section "Clicks" of `docs/protocol/mokly-viewer-element-selection.md`
      states the rule. Milestone 8 wires the clicks and the hover outline to
      the rule, as its first TODO says, and deletes the item.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Give the canvas selection this rule. The map gives the element's
        owner region, and the usage ranges give the region around each
        region. The frame's click event stays as it is.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
  - [x] Add a viewer test with an instance that writes text directly into
        its parent element. While the instance is selected, or holds the
        selected element, a click on that text keeps the selection.
        Branch: `calummoore/element-inspection-element-selection-m7-310o`.
- [x] Add viewer tests for the loader, the reducer, and the host features.
      Branch: `calummoore/element-inspection-element-selection-m7-310o`.

## Milestone 8: Element selection UI

Tags: ui

Depends on: 1, 7, 16, 17, 18, 21

Show element selection on the canvas and in Inspect, as the mockups of
Milestones 1 and 16 draw it. Under decision 8's option I, the element clicks
apply in Inspect only.

- [x] Add the clicks of decisions 2 and 7 to the canvas in Inspect: the
      second click, the first click outside every component, Escape, and the
      hover outline of the element that the next click selects. Escape steps
      up under decision 17's C, with the rule that Milestone 21 added to the
      canvas selection.
      Note of 2026-12-08: Milestone 21 wired the Escape rule of decisions 2
      and 17's C for every kind of selection, so this TODO's Escape part is
      the active frame of the TODO "Keep the frame active after an Escape that
      steps up the selection".
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
  - [x] Apply option A of item 141,
        `plans/follow-ups/second-click-on-instance-text-leaves-it.md`. Wire the
        second click of `packages/viewer/src/shell/use_canvas_selection.ts`
        and the hover outline to the rule that Milestone 7 gives the canvas
        selection: a click selects the element under the pointer only when
        the component that decides the click holds that element, and
        otherwise the selection stays. The hover outline shows what a click
        there would select, so over the own text of such an instance it draws
        no outline. Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
  - [x] Draw the hover outline of a host's element pick, which shows the
        element under the pointer, with the hover outline of the canvas
        (design call of 2026-12-04 in "Design calls of Milestone 7").
        Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Draw the hover outline of an instance with copies with the copy that
      `clickCopy` in `packages/viewer/src/shell/canvas_click_copy.ts` gives,
      and with the boxes of that copy's range. The frame's `hover` event
      carries the boxes of every copy of the key
      (`packages/frame/src/probe/inspection.ts:106`), so the outline cannot
      draw them as they come. The test starts at a frame `hover` event, with
      the later copy in its own parent element, so that it fails when the
      outline takes the first copy or the boxes of every copy.
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Keep the frame active after an Escape that steps up the selection. Every
      other Escape keeps today's rule for the active frame (design call of
      2026-12-03 in "How the frame stops links in Inspect"). Also update the
      sentence of the shipped guide `docs/guides/catalogue/browse.md:85` that
      says that Escape ends the active frame, with the
      `external docs implementor`.
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Change the empty hint in
      `packages/ui/src/inspect-selection/inspect-selection.tsx` to "Click an
      element on a frame to inspect it." Add no Elements row to a
      component's Selection section, because decision 15's C replaces the
      keyboard path with the Layers tree.
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Extend `CanvasSelection`, `InspectSelection`, `BoxModel`, and
      `SelectionPill` in `packages/ui/src` for an element. The chip and the
      pill name the holding component, under decision 16's B. The path and
      the children are not buttons, under decision 15's C. Show no path and
      no children in the Selection section, because the Layers tree shows
      them (design call of 2026-12-03 in "The Layers tree").
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Wire the element details in `packages/viewer/src/shell/selection_details.ts`
      and the Inspect container.
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Show the state of a frame whose element details are not available.
      The line "Element details aren’t available for this frame." stays
      below the Selection head while the tree's head shows it too (design
      call of 2026-12-03 in "The Layers tree"). Both places take the line
      from one source, as the design call of 2026-12-04 in "The Layers tree"
      on `Loading element details…` says.
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Update the section "Select on a frame" of the shipped guide
      `docs/guides/catalogue/details.md` for element selection, with the
      `external docs implementor`.
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.
- [x] Add browser specs for element selection in Serve, in a static build,
      and with `postMessageAdapter`.
      Branch: `calummoore/element-inspection-element-selection-ui-2bh9`.

## Milestone 9: Element reference alignment

Depends on: 3

Add the one implementation of the map alignment of decision 3, for hosts
such as Mokly Cloud's server. No Mokly path runs it.

- [x] Add the crate `crates/mokly-element-match`, which depends only on
      `mokly-model`, with its README in the order of the `documentation`
      skill. Build it.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Pair regions by key and placement.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Inside each pair, anchor unchanged runs of rows, accept one changed row
      between two anchors, then pair unique `id`s, then unique tag and text
      digests, then accept a scored guess above the minimum and with the
      lead.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Give each earlier element one result: present, present with a changed
      row, moved, matched with its score, changed, or missing. Serve each
      later element at most once.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.
- [x] Add a test corpus of map pairs with their expected results: an
      inserted row, swapped sibling text, a class change, a moved element, a
      removed owner, and repeated slot placements.
      Branch: `calummoore/element-inspection-core-maps-m3-m4-m9-pqv3`.

Evidence: `.context/element-inspection/milestone-9/`.

## Milestone 10: Host transport for the viewer's own reads

Depends on: 2

Route the viewer's own reads through the host transport of decision 6, and
let Mokly Cloud's app read private files through it.

- [x] Add the optional transport to `MoklyViewerProps` in
      `packages/viewer/src/host/types.ts`. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.
- [x] Route the comparison documents and the previous versions through it,
      in `packages/viewer/src/previews/presentation.ts` and the fetch of
      `packages/viewer/src/viewer/environment.ts`, and keep every response
      check. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.
- [x] Implement the transport in Mokly Cloud's app for a private catalogue,
      with the renewal after a 401 of
      `packages/app/src/viewer/catalogue-source.web.ts`, and pass it from
      `packages/app/src/viewer/published.web.tsx`. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.
- [x] Add viewer tests for the transport and app tests for the renewal. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.

## Milestone 11: Private comparisons in Mokly Cloud's app

Tags: ui

Depends on: 1, 10

Show private comparisons and previous versions as the mockups draw them.

- [x] Remove the private comparison overlay and its `comparison` error
      handler from `packages/app/src/viewer/published.web.tsx`. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.
- [x] Move the step at `packages/app/src/_tests_/viewer/access.spec.ts:198-233`
      to a private comparison that loads through the transport. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.
- [x] Delete `plans/follow-ups/private-comparison-overlay-blocks-current.md`,
      and name it in the commit message. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.
- [x] Update `docs/development/cloud.md` and `docs/ops/preview.md`, which
      describe the overlay. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.
- [x] Smoke-test a private comparison and a private previous version in the
      local cloud stack of `npm run dev:cloud`. Branch: `calummoore/element-inspection-host-transport-m10-cin5`.

## Milestone 13: Answers of 2026-12-02 in the Rust core

Depends on: 3, 9

Apply Cal's answers of 2026-12-02 to the open review items of the core maps
branch, and the Rust side of decision 9.

- [x] Review item 46, option E: one alignment call gets a work budget that
      every stage charges, with the strings of both maps first mapped to
      shared integer ids and their bytes charged. Past the budget, `align`
      returns a typed "too large" result. Document both in
      `docs/protocol/mokly-element-references.md`. Delete
      `plans/follow-ups/alignment-call-has-no-work-bound.md`.
      Branch: `calummoore/element-inspection-core-answers-m13-3bea`.
- [x] Decision 9, option E: list the rules of a valid map once in
      `docs/protocol/mokly-element-map.md`, check them in a Rust reader in
      `mokly-model`, and test the reader with one corpus of broken maps and
      of the core's real output, which the viewer's reader of Milestone 7
      also runs.
      Branch: `calummoore/element-inspection-core-answers-m13-3bea`.
- [x] Review item 44: `align` takes a map that the Rust reader checked.
      Delete `plans/follow-ups/alignment-invalid-owner-gives-certain-match.md`.
      Branch: `calummoore/element-inspection-core-answers-m13-3bea`.
- [x] Review item 3, option B: give the serializer one rule for nested
      `noscript` end tags, and test both scripting modes. Delete
      `plans/follow-ups/nested-noscript-changes-element-numbers.md`.
      Branch: `calummoore/element-inspection-core-answers-m13-3bea`.
- [x] Update the related follow-up items that these answers change, and
      regenerate the cloud contract fixtures if their bytes change.
      Branch: `calummoore/element-inspection-core-answers-m13-3bea`.

## Milestone 14: The element pick under a box limit

Depends on: 5

Apply Cal's answer of 2026-12-02 to finding 81 of the Milestone 5 review.

- [x] Option D: in the shared runtime, read the element from the browser's
      hit test before the instance read. During an element pick, a box limit
      of the instance read gives the pick's hover and click `key: null` and
      empty `boxes`, and the frame sends no `limit` event. A click on any
      numbered element reports it and stops its default action. A usage or
      marker failure still ends the pick.
- [x] Write both changed rules in `docs/protocol/mokly-frame-elements.md`,
      section "Element Pick", and in the reuse rule of
      `docs/protocol/mokly-frame-probe-wire.md`.
- [x] Add runtime tests for hover and click with targets outside and inside
      an instance that passes each of the three box limits. Delete
      `plans/follow-ups/element-pick-ends-on-instance-box-limit.md`.

Evidence: `.context/element-inspection/checks/m14-orchestrator.log` and
`.context/element-inspection/item-check-m14.md`. Commit `1f84fac39`.

## Milestone 15: Answered follow-up items

Depends on: none

Apply Cal's answers of 2026-12-02 to two follow-up items that the review of
the host transport branch raised.

- [x] Option A of `plans/follow-ups/product-style-rules-without-a-writer.md`:
      delete the product style rules that no code writes, with a recorded
      search for each, and delete the item. Branch: `calummoore/element-inspection-answered-follow-ups-b9o4`.
- [x] Option B of `plans/follow-ups/related-lines-name-deleted-items.md`: fix
      the stale references to deleted items, check the follow-up references
      in `tests/markdown_links.test.ts`, and delete the item. Branch: `calummoore/element-inspection-answered-follow-ups-b9o4`.

## Milestone 16: Mockups of Browse, Inspect, and Layers

Tags: mockup

Depends on: 1

Draw option I of decision 8 in the design catalogue: the two modes, the split
of the right panel, and the Layers tree at the top of Inspect. Cal answered
decisions 13 to 22 on 2026-12-03. The design section "Browse and Inspect" and
the TODOs of Milestones 8 and 16 to 21 follow the chosen options.

- [x] Draw the right panel's tabs Browse, Inspect, and Changes, under
      decisions 13's A and 22's A, in
      `examples/basic/specs/design/canvas/parts/panel.tsx`. Draw them also in
      the library parts `panels/panel-tabs.tsx` and `panels/phone-dock.tsx`
      under `examples/basic/specs/design/library`.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Split today's Inspect drawing between Browse and Inspect, as the design
      section "Browse and Inspect" says, in the `inspect*.tsx` parts of
      `examples/basic/specs/design/canvas/parts`. Inspect holds the Layers
      tree at its top, then Selection, Props, and Usage, under decisions
      14's B and 15's C. The Components section goes.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Give every Canvas artboard its tab. For example, `design/canvas/overview`,
      `inspect/unchanged`, and `inspect/frames` move to Browse.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Add a Canvas page for Browse with at most five screens:
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] Welcome in Browse, with the pointer on a link and no outline.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] Highlight components on in Browse, under decision 21's A: the masks
        and the labels draw, and the links still follow.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] A variant set in Browse, with a frame chosen from Variants.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] A page or a document with Browse alone.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] A phone whose dock names Browse.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Add the Canvas page `design/canvas/layers` with at most five screens:
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] Inspect with the Layers tree at its top and nothing selected, at the
        tree's default depth.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] An element selected on the canvas, its path open in the tree, and a
        saved state with a row hover and its canvas outline.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] Slot content selected under decision 16's B: the chip and the pill
        name the Toolbar, and the tree's slot row names Welcome as the
        writer.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] A frame without element details, with component rows only, nested
        as the usage ranges nest on the page.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
  - [x] The phone's Inspect sheet under decision 14's B, with the tree at its
        top and the details below it. Draw no Layers sheet and no catalogue
        tab.
        Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Draw the tree as a design part under `examples/basic/specs/design/library`,
      with its styles under `examples/basic/design-library`.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Moved from Milestone 1: redraw the hover and the selected states of
      `design/canvas/elements` under decision 7's D in Inspect. Redraw
      `elements/path` and its saved state under decision 15's C: the Layers
      tree replaces the keyboard path, so the steps show in the tree at the
      top of Inspect.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Add the new screens to `tests/fixtures/design/inventory.json` and
      `tests/fixtures/design-library/browser-inventory.json`.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Run the mockup check named in `AGENTS.md` and the cloud mockup check of
      `docs/mockups/README.md`. Smoke-test the changed pages through
      `npm run dev`.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Update the READMEs next to the changed mockups.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show. Settle each open note of the design section "Browse and
      Inspect" with a design call, or raise it as a decision.
      Branch: `calummoore/element-inspection-mockups-m16-a9kk`.

Evidence: `.context/element-inspection/milestone-16/ledger.md`,
`report-phase1.md`, `report-phase2.md`, and the screenshots under
`.context/element-inspection/milestone-16/screenshots/`.

## Milestone 17: Documentation of Browse, Inspect, and Layers

Depends on: 16

Write the requirements and the decisions in force for option I of decision 8
and for Cal's answers of 2026-12-03 to decisions 13 to 22.

- [x] Moved from Milestone 2: write the click rules of decisions 7 and 8 as
      the rules of each mode. Inspect never follows a link, and Browse never
      selects a component or an element. The pages:
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-viewer-selection-canvas.md`, section "Clicks By
        Tab".
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-component-inspector-design.md`: the tabs
        Browse, Inspect, and Changes, the panel split with the Layers tree at
        the top of Inspect, and the full page load of decision 18's A.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-viewer-selection.md`: the panel state.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-shell-device-chrome.md`: the dock, the pill,
        and the Inspect sheet with the tree at its top and the details below
        it. The sheet has no separator. Its tree takes up to two fifths of the
        sheet's body at each sheet height, and less while its open rows need
        less (design call of 2026-12-03 in "The Layers tree").
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] Lines that the checks found under the same decisions: the Used by
        link, "in every tab", and the rule of a mount without `inspect`
        (decision 20's A) in the canvas selection page, and the record of a
        removed screen, the Variants link, the split of Inspect, and "every
        frame mode" in `docs/protocol/mokly-viewer-selection.md`. The section
        "Active Catalogue Visibility" moved to
        `docs/protocol/mokly-viewer-catalogue-visibility.md` for the 250-line
        cap, and the links of `docs/protocol/mokly-branch-point-lookup.md` and
        `docs/protocol/mokly-navigation.md` follow it.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Write decision 7's D for nested components, the holding component of
      decision 16's B, and the Escape of decision 17's C in
      `docs/protocol/mokly-viewer-element-selection.md`. Drop "a click
      outside every link" there. Write the chip and the source of slot
      content in `docs/protocol/mokly-component-inspector-design.md`.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The record of decision 2 on the element selection page names an
        element mode inside Inspect and a list of the view's components, so
        it does not conflict with the modes of decision 8.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Add a page for the Layers tree, such as
      `docs/protocol/mokly-viewer-layers.md`, with the tree's place, data,
      rows, default depth, following rules, keys, and unavailable state. The
      page and the inspector design say that the tree is the top part of
      Inspect, above Selection, under decision 14's B. A separator that the
      reader drags splits the height between the tree and the details, and
      the details scroll apart. The tree starts at two fifths of the panel's
      body, and the shell keeps the split for each origin (design call of
      2026-12-03 in "The Layers tree"). Rows indent 12px for each level from
      an 8px root inset, with one 1px guide for each ancestor level. A name
      never wraps or ends in an ellipsis. The tree's region scrolls sideways,
      a selection scrolls its row's start into view, and the row fills span
      the scroll width (design call of 2026-12-03 in "The Layers tree"). A
      selection also opens its own row, whatever its kind. A tree whose frame
      changes, such as after a phone pick or a change of the Frames filter,
      opens at its default depth, and a selection that clears on the same
      frame keeps each row as the reader left it (design calls of 2026-12-03
      in "The Layers tree").
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The page also states the design calls of 2026-12-03 in "Design calls
        of Milestone 17": the row of an instance that renders nothing, the
        separator keys, and a press on a slot row.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Under decision 15's C, remove the rules of the Components list from
      `docs/protocol/mokly-component-explorer.md`, section "Components In
      The Screen Inspector", and keep the rules of that section that still
      hold, such as what Selection shows, the labels, and the Used by route.
      The Nested components rule of a composed component's page goes too:
      the explorer's section "Catalogue And Component Pages", lines 84-86 at
      commit `55cc59b57`. Remove the Components section from Inspect's
      sections in the inspector design. The list's count line and its waiting and
      unavailable states move to the Layers page. Replace the keyboard path
      of the element selection page with the Layers tree. Say there that the
      Selection section shows no path and no children (design call of
      2026-12-03 in "The Layers tree"). That page's section "Keyboard Path"
      is at lines 95-108 of commit `402ec545e`. The tree opens the
      selection's path and its own row, so it shows a selected component's
      top elements and a selected element's children (design call of
      2026-12-03 in "The Layers tree").
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The section "Maps" of the element selection page, the section
        "Reads" of `docs/protocol/mokly-element-map.md`, and the read sentence
        of `docs/protocol/cloud/catalogue-hosting.md` state the map load rule
        of Cal's answer A to finding 95, because decision 15's C removes the
        keyboard path that a component selection read the map for. The
        hairline list of `docs/protocol/mokly-viewer-palette.md` drops the
        instance tree. The explorer's highlight masks and its section "Frame
        And Delivery Boundary" moved to
        `docs/protocol/mokly-component-inspection-boundary.md`, and its
        compare modes and links to
        `docs/protocol/mokly-component-page-comparisons.md`, for the 250-line
        cap.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Move the Frames filter and Highlight components to Browse in
      `docs/protocol/mokly-shell-canvas-stage.md`,
      `docs/protocol/mokly-component-workspace-design.md`, and
      `docs/protocol/mokly-component-explorer.md`. Write the highlight rule of
      decision 21's A in `docs/protocol/mokly-viewer-selection.md` and in the
      element selection page: in Browse, every highlight only draws, and the
      frames stay in mode `off`. In the component explorer, write that
      selecting a nested component focuses the highlight on it. Opening or
      closing a Layers row does not focus the highlight (design call of
      2026-12-03 in "Highlight components"). In the explorer's section
      "Highlight Components", lines 162-164 of commit `402ec545e` say that
      selecting a region selects its instance, and lines 190-191 say that,
      while the switch is on, selecting an outlined region inspects it rather
      than following its product link. Write there that in Browse a label
      selects its component and selects Inspect, and that a label only draws
      in an entry that shows Browse alone. A label takes the clicks over its
      own area, also where it covers a page link, and every other click of
      Browse reaches the page (design calls of 2026-12-02 and 2026-12-03 in
      "Highlight components").
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The explorer states the highlight focus of a selected element and the
        Escape focus of each tab (design calls of 2026-12-03 in "Design calls
        of Milestone 17"). The workspace design and
        `docs/protocol/mokly-component-design.md` disable the switch while a
        compare mode other than Current shows. Decision 21's A is recorded
        once, in the selection contract, which the element selection page and
        the explorer link.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Under decision 19's A, the scroll rules of
      `docs/protocol/mokly-shell-canvas-stage.md`, section "Active Frame",
      stay. Update that section for the modes: Variants and a frame's label
      make a frame active in Browse too, a Layers row replaces the component
      tree, and one active frame holds in every tab.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The section also states that the frame of a kept selection becomes
        active when Inspect shows again (design call of 2026-12-03 in "Design
        calls of Milestone 17").
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] In `docs/protocol/mokly-shell-canvas-stage.md`, section "Active Frame",
      write that an Escape that steps up the selection keeps its frame active.
      Every other Escape keeps today's rule for the active frame (design call
      of 2026-12-03 in "How the frame stops links in Inspect").
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Add the frame's Inspect state of decision 20's A to
      `docs/protocol/mokly-frame-adapter.md` and to the wire messages of
      `docs/protocol/mokly-frame-elements.md`, in wire version 6. In
      `docs/protocol/mokly-frame-canvas-input.md`, section "Scroll And Press",
      line 109 of commit `55cc59b57`, write the press rule of decision 20's A.
      While the Inspect state is on, the frame stops the default action of
      each unmodified primary press. A mount without the method keeps today's
      rule.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The contract of the state is the new page
        `docs/protocol/mokly-frame-inspect-state.md`, and the state is a kind
        of the state channel of
        `docs/protocol/mokly-frame-adapter-cross-origin.md`. The adapter's
        `off` restores link activation unless the state is on, and the
        version 6 page and the frame wire row of
        `docs/protocol/mokly-format-versions.md` name the `inspect` request.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Update `docs/protocol/mokly-shell-canvas-inventory.md`,
      `docs/protocol/mokly-design-component-library-canvas.md`, the artboard
      table of the inspector design, and the cloud page
      `docs/protocol/cloud/product-mockups-viewer.md`. In the Canvas
      inventory of commit `55cc59b57`, the stage rows at lines 33-35 gain
      `stage/component-set/toolbar-secondary-browse`, and the count of
      screens and saved variants at lines 88-89 follows the new states. In
      the tree of commit `402ec545e`, remove each total and each member list
      of the library at `docs/protocol/mokly-design-component-library.md:39-41`,
      `docs/protocol/mokly-design-component-library-canvas.md:5-7`, and
      `docs/protocol/mokly-design-components.md:20-23` and `:62`. Keep the
      rest of each sentence, so that the inventory tables stay the only list.
      The line numbers below are those of commit `402ec545e`:
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The Canvas inventory lists the Browse and Layers folders, and its
        folder summary at lines 7-12 names them. Under
        `design/canvas/layers/default`, it lists three saved states. `closed`
        shows Welcome on Inspect with nothing selected and no phone sheet, and
        its dock opens `layers/default`. `highlight` shows Inspect with
        Highlight components on and nothing selected. `highlight-nested` shows
        the Toolbar's first Action selected at the highlight's nested depth. A
        phone opens the Inspect sheet on both highlighted states.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] Details' rows of the Canvas inventory, lines 60-65, gain
        `outcomes/added/inspect`, Details on Inspect with nothing selected
        and no phone sheet, and `outcomes/added/inspect-sheet`, the same
        state with the Inspect sheet open. The dock of the first opens the
        second. Line 60 names Details on Browse, and its Inspect tab and
        that of `outcomes/added/changes` open `outcomes/added/inspect`. The
        `outcomes/added` row of the inspector design's artboard table, line
        176, names these Inspect states.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The links of these states: Close panel of `inspect/props` and of
        `layers/default` opens `layers/default/closed`, and Close panel of
        `props/read-only/no-props` and of `outcomes/added/inspect-sheet`
        opens `outcomes/added/inspect`. A catalogue row opens the link of its
        destination's tab strip for the current tab. Where the strip has no
        link for that tab, the row opens the destination, or on Inspect the
        strip's Browse link where one exists.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The change that rewrites the Canvas inventory's folder summary at
        lines 7-12 and its totals at lines 88-89 also narrows or deletes
        `plans/follow-ups/canvas-inventory-after-storybook-stories.md`.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The Canvas inventory also gains `elements/hover/nested` and the
        Milestone 16 states of the stage parent, and it rewrites the rows of
        the fifteen artboards that Milestone 16 redrew. The change deletes
        `plans/follow-ups/canvas-inventory-after-storybook-stories.md`,
        because its option A is complete with the row of the Storybook
        stories branch in the section "Depicted Branches".
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Correct the statements about the Canvas artboards, their tabs, and their
      design links that the Milestone 16 mockups made false. The line numbers
      are those of commit `55cc59b57`. The pages:
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-component-controls-design.md`, section "Controls
        Panel", lines 8-9 and 37-38: the Layers tree stands above Props.
        Variants sits in Browse, on `stage/component-set/default`, which the
        Browse tab of `props/editing` opens. Section "Owning Catalogue", lines
        91, 105, and 109: the folder holds fifteen saved variants, with the
        Browse states `props/read-only/browse` and
        `props/read-only/disabled-browse`. The Disabled row names
        `stage/component-set/disabled-inspect`. The `loading/entry` row goes,
        because that artboard shows Browse, and `props/loading` draws those
        Props states. At commit `402ec545e`, the count sits at line 101, and
        line 120 names `stories/failed/inspect`, which now holds the failed
        story's Props.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-component-design.md`, section "Component Pages",
        lines 12-13, 29-32, 102, and 134-137: the panel has Browse, Inspect,
        and Changes. Variants, Farewell's record on
        `components/removed/consumer`, and the evidence of an entry without
        Changes sit in Browse. Section "Screen Inspection", lines 144-154: the
        Layers tree replaces the Components section, and its rows open the
        selection artboards. Section "Storybook Stories", lines 188-189 and
        202-206 of commit `402ec545e`: the Variants list sits in Browse, and
        `stories/failed` shows Browse, so Props edits the story's args on
        `stories/failed/inspect`.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-component-design-inventory.md`, section "Owning
        Catalogue", lines 18-52: the table gains the saved states
        `components/usage/browse`, `components/inspection/browse`,
        `components/inspection/unavailable-browse`,
        `components/removed/browse`, `props/read-only/browse`, and
        `props/read-only/disabled-browse`. At commit `402ec545e`, rows 59 and
        61-63 open the Browse sheet on a phone, and the table gains
        `stories/failed/inspect`. Section "Storybook Stories", lines 114-125
        of that commit: Variants, the phone sheet, the Changes-filter row, and
        the selected story frame are on Browse. The Menu's own page has no
        Inspect artboard, so no artboard draws Props asking for a variant.
        Lines 120-122 of that commit: the Menu row of `stories/failed/changes`
        and of `stories/failed/inspect` opens the Menu's own page,
        `stories/storybook/changes-filter`, on the Changes tab too, where it
        was a picture. The Menu has no Changes or Inspect artboard, so the
        row opens that Browse page.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-component-workspace-design.md`, section "Nested
        Components", lines 63-69: `stage/component-set/toolbar` shows Browse.
        The Layers tree of `stage/component-set/toolbar-inspect` shows the
        Toolbar's nested Actions, and no Components or Nested components
        section remains. Section "Comparison Details", lines 133-141: the
        evidence of an entry without Changes sits in Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-css-evidence-shell.md`, section "Shell
        Presentation", lines 28-29, 67-69, and 73-74: the evidence of an entry
        without Changes, such as `evidence/unchanged`, sits in Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-design-components.md`, section "Reuse And
        Component Boundaries", lines 106-111: Browse holds the descriptions,
        the metadata, the tags, and the Frames filter. Inspect holds the
        props.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-design-links-comparisons.md`, section "Scheme,
        Comparison, And Tag States", lines 30-33: a Changes artboard's Browse
        tab opens `overview` for Welcome and `components/usage/browse` for the
        Default variant. Welcome's Inspect tab opens `layers/default`. Lines
        45-47: the tour's step frames follow their links on Browse, and stay
        inert on Changes. Lines 52, 67-69, and 100 name Browse, not Inspect.
        These lines hold the ignored-only Welcome's evidence, the title of
        `evidence/unchanged`, the changed page's tab and state, and the Tags
        chips.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-design-links-navigation.md`, section "Navigation
        Controls", lines 20, 22, 23, 27, 29, 33, and 58-61: the "on Inspect"
        rows open the same Browse artboards from Browse and Inspect, apart from
        Details, whose row opens `outcomes/added/inspect` from Inspect. The tab
        row adds Browse, which opens `overview` for Welcome, and Welcome's
        Inspect tab opens `layers/default`. The row also names the pairs that
        keep their subject across the tabs: the two variant sets, each chosen
        Action variant, and each Toolbar Action. A Layers row replaces the
        component tree, and Browse shows the subject's path, tags, and
        description. Line 33 adds the sketches' Action links, and the sketch
        links follow on Browse artboards only, not on Inspect, on Changes, or in
        library samples. At commit `402ec545e`, line 33 also names the
        handbook's Open Welcome link on `browse/page` and the Toolbar's two
        Actions on `stage/component-set/toolbar`, which follow on Browse too.
        Section "Screen Variants", lines 70-78 and 84-86: Variants sits in
        Browse, and Default opens `stage/component-set/default`. In a static
        build, Default and Disabled open `props/read-only/browse` and
        `props/read-only/disabled-browse`.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-design-links-navigation.md`, the states of the
        second review, at the lines of commit `402ec545e`. Line 27:
        `browse/highlight` and `layers/default/highlight` are a pair that
        keeps Highlight components on across the tabs, and the Browse tab of
        `layers/default/highlight-nested` opens `browse/highlight`. The
        Inspect tab of `inspect/frames` still opens `layers/default`. The
        Inspect tab of `outcomes/added` and of `outcomes/added/changes` opens
        `outcomes/added/inspect`. Line 29: the Action · primary row of
        `layers/default/highlight` opens `layers/default/highlight-nested`.
        A highlight label of an entry that shows Browse alone, such as the
        Example tour, is a picture (design call of 2026-12-03 in "Highlight
        components"). Line 30: the dock of `layers/default/closed` opens
        `layers/default`, and the dock of `outcomes/added/inspect` opens
        `outcomes/added/inspect-sheet`. Lines 39-40: a row opens the link of
        its destination's tab strip for the current tab. Where the strip has
        no link for that tab, the row opens the destination, or on Inspect
        the strip's Browse link where one exists. So from Inspect, the rows
        of Welcome, Details, the Action, and the Toolbar open
        `layers/default`, `outcomes/added/inspect`,
        `stage/component-set/inspect`, and
        `stage/component-set/toolbar-inspect`. Lines 53-56: Close panel of
        `inspect/props` and of `layers/default` opens
        `layers/default/closed`. Close panel of `props/read-only/no-props`
        and of `outcomes/added/inspect-sheet` opens `outcomes/added/inspect`.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-shell-canvas-inventory-states.md`, section
        "Inventory", lines 34, 35, 37, and 38: these rows show Browse, also in
        the phone sheet. Section "Loading And Recovery", lines 47-50 and
        56-57: `loading/entry` keeps Browse, and Welcome has Browse and
        Inspect while Changes checks. Section "Search And Evidence", lines 64
        and 70-71: the tag chips and the evidence sit in Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-shell-design-catalogue.md`, sections "Depicted
        Catalogue" and "Canvas States", lines 24-25 and 85-86: Browse shows
        the Path row, and Profile has Browse and Inspect. Lines 98-101:
        Farewell and Timeline open on Browse. Section "Transitions", lines
        115-124: the Getting started row opens `browse/page`. From Browse, the
        changed rows open `flows/tour`, `outcomes/moved/inspect`, and
        `outcomes/removed/inspect`. Lines 138-145: the Browse tabs return to
        the overview and to `flows/tour`, and Welcome's Inspect tab opens
        `layers/default`. Lines 154-158: Layers rows and the Variants in
        Browse open their selections, and the Elements row, the path, and the
        children are gone. At commit `402ec545e`, lines 110-126: from
        Inspect, the rows of Welcome, Details, the Action, and the Toolbar
        open `layers/default`, `outcomes/added/inspect`,
        `stage/component-set/inspect`, and
        `stage/component-set/toolbar-inspect`, through the tab strip of each
        row's destination. Lines 140-141: Details' Inspect tab opens
        `outcomes/added/inspect`. Lines 154-158: the Action · primary row of
        `layers/default/highlight` opens `layers/default/highlight-nested`,
        and the Example tour's highlight labels are pictures (design call of
        2026-12-03 in "Highlight components").
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-shell-design-inventory.md`, section "Loading
        State Retries", lines 40-47: the runtime-only states add
        `components/inspection/browse`.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-viewer-appearance-mockups.md`, section "Canvas
        Family", lines 45-46: the Frames filter sits in Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] Lines that the checks found under the same mockups:
        `docs/protocol/mokly-component-design.md` (the empty line of the
        Layers head and the switch in the Browse tab),
        `docs/protocol/mokly-design-links-comparisons.md` (the Inspect tab of
        a filtered tag state), `docs/protocol/mokly-design-links-navigation.md`
        (the Getting started, Fit, and Default rows), and the Fit bullet of
        `docs/protocol/mokly-shell-design-catalogue.md`.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Correct the product rules that still put a part that moves to Browse in
      Inspect. Also correct the rules that name only the Inspect and Changes
      tabs. Browse holds the head with its Details rows, the rationale, the
      evidence of an entry without Changes, Variants, and Frames. The line
      numbers are those of commit `55cc59b57`. The pages, then a search for
      the rest:
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-branch-point-lookup.md`, section "Consumers",
        lines 103 and 109-110: Variants now belongs to Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-changes-controls.md`, section "Screen controls",
        lines 83 and 86: the head with its `Changed views` row now belongs to
        Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-component-explorer.md`, section "Catalogue And
        Component Pages", lines 23-24: Variants now belongs to Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-html-screens.md`, section "Front Matter", line 37:
        the Address row is one of the head's Details rows, which now belong
        to Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-moves.md`, section "Result", lines 182-184:
        Variants now belongs to Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-removed-previews.md`, section "Behavior", lines
        14-15: the head with the base commit's record now belongs to Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-shell-design.md`, section "Layout", lines
        146-148: the rule names only the Inspect and Changes tabs, without
        Browse. Line 155: the head with its Details rows now belongs to
        Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-shell-design-navigation.md`, section "Tree",
        line 97: Variants now belongs to Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] `docs/protocol/mokly-variant-navigation.md`, section "Navigation
        Rows", lines 6, 21, and 33-34, and section "Changes Rows", lines 56-60
        and 73-75: Variants now belongs to Browse.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] Search `docs/protocol` for "Inspect's" and "in Inspect". Correct each
        other rule that still puts a moved part in Inspect.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] The search also changed `docs/protocol/mokly-navigation.md`,
        `mokly-viewer-appearance.md`, `mokly-component-controls.md`,
        `mokly-viewer-palette.md`, and the current frames of
        `mokly-changes-controls.md` and `mokly-variant-navigation.md`. The top
        bar rules of `docs/protocol/mokly-shell-design.md` moved to
        `docs/protocol/mokly-shell-design-top-bar.md` for the 250-line cap, and
        the search keys link of `docs/protocol/mokly-frame-canvas-input.md` and
        the tag picker's Related Docs follow it.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Start each changed page whose behaviour is not built with a status line.
      Link the milestone that builds it: Milestone 7, 8, 18, 19, 20, or 21.
      Keep each page under the 250-line cap.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Add the new page to `docs/protocol/README.md`.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] Add the five pages that the milestone split off for the 250-line cap.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
  - [x] Add `docs/protocol/mokly-shell-canvas-use-case.md`, which the branch
        split off the canvas stage page after the merge of `630bd1b7f`, for
        the 250-line cap.
        Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Update the follow-up items that name a changed protocol section, as the
      `plans` skill says, and fix the links to the deleted item.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Apply the fix-now findings of review round 1 of this branch to the pages
      and the follow-up items, as the findings file says. The fixes split off
      `docs/protocol/mokly-navigation-presentation.md` and delete
      `plans/follow-ups/shell-design-names-retry-for-comparisons.md`, whose
      sentence the shell design page no longer has.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.
- [x] Apply the fix-now findings of review round 2 of this branch, as the
      findings file says. Under decision 20's A, the fixes add the section
      "Forwarded Activations" to `docs/protocol/mokly-frame-link-navigation.md`,
      a page that no earlier TODO names, and they move the remaining code
      names of `docs/protocol/cloud/product-mockups-viewer.md`.
      Branch: `calummoore/element-inspection-docs-m17-a2js`.

Evidence: `.context/element-inspection/m17/` holds the ledger, the briefs, and
the report of each part. The review of the branch is in
`.context/reviews/calummoore/element-inspection-docs-m17-a2js/findings.md`.

## Milestone 30: Mockups of answer 144

Tags: mockup

Depends on: none

Draw Cal's answer C of 2026-12-04 to item 144,
`plans/follow-ups/phone-selection-under-open-sheet.md`, on the phone
artboards. On a phone, when the reader selects in the open sheet, or opens the
sheet over a selection, the canvas pans so that the selection's box, its tags,
and the labels of its highlight depth stand above the sheet. A selection made
in an expanded sheet first lowers the sheet to its compact height. The
milestone also draws Cal's answer A of 2026-12-05 to item 148,
`plans/follow-ups/selection-taller-than-sheet-strip.md`: a selection whose
marks do not fit above the sheet pans its name tag, or its frame's label, to
the bottom of the entry bar. The section "Compact Layout" of
`docs/protocol/mokly-shell-device-chrome.md` states the rules. Milestones 18
and 19 build them after this milestone.

- [x] Redraw the phone artboards that draw a selection under an open sheet,
      under answer 144. Take them from the item, and check each phone
      artboard of `tests/fixtures/design/inventory.json` too, because the
      item's list comes from a build of commit `b54994f2a` at 390 × 844. The
      item names these. A build of commit `f44456779` at 390 × 844 shows no
      other phone artboard with marks under an open sheet.
      Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
  - [x] `design/canvas/layers/default/highlight-nested`, whose compact sheet
        covers the second Action, its moved label `Action · secondary`, and
        most of the selection's size tag. Its saved state
        `design/canvas/layers/default/highlight-nested-closed` stays as the
        destination of Close panel. At 390 × 844 the canvas of both states
        pans 48.0px, because the canvas keeps its pan when the sheet closes.
        Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
  - [x] Two artboards whose compact sheet covers a selection:
        `design/canvas/layers/sheet` and `design/canvas/browse/variant`. At
        390 × 844 their canvas pans 60.1px and 9.8px. The two story states,
        `design/canvas/stories/failed` and its saved state
        `design/canvas/stories/failed/inspect`, wait under the last sub-TODO.
        Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
  - [x] Nine artboards with a selection under the expanded sheet:
        `design/canvas/layers/components`, `design/canvas/elements/path`, its
        saved state `design/canvas/elements/path/actions`,
        `design/canvas/elements/unavailable`, `design/canvas/components/usage`,
        `design/canvas/inspect/sections`, `design/canvas/elements/hover`,
        `design/canvas/elements/hover/nested`, and
        `design/canvas/layers/element/hover`. Under answer 144, the product
        reaches these states only after the reader expands the sheet again.
        So redraw each at the compact height, or keep it as that later state.
        All nine now draw the compact sheet, and on a phone
        `design/canvas/inspect/sections` opens its details at the Usage
        section, under the design call of 2026-12-04 in "Phone and compact
        layout".
        Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
  - [x] The mockups' compact stage gives a pan no effect: in
        `examples/basic/design-canvas-compact.css`, `.cv-view[data-cv-pan]`
        has the rules of `.cv-view`, and the stage resets the margin of a pan.
        Draw the pan with a shared stage hook that takes the area from the
        drawn selection, where
        `examples/basic/specs/design/canvas/parts/stage.tsx` sets
        `data-cv-pan`. The stage now takes one drawn selection: an instance,
        an element, or a frame. The hook `useSheetPan` of the new
        `examples/basic/specs/design/canvas/parts/sheet_pan.ts` gives the area
        of its marks to the stage's view, and the new
        `examples/basic/design-canvas-pan.css` moves the selection's frame:
        the least pan while its marks fit above the sheet, and under Cal's
        answer A of 2026-12-05 to item 148 when they do not.
        Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
  - [x] The item computes that the selected frame of
        `design/canvas/stories/failed` needs about 246px with its tags, more
        than the strip of about 235px above the compact sheet at 390 × 844.
        A build of commit `f44456779` at 390 × 844 measures 239.0px, from the
        frame's label at y 113.0 to the end of the size tag at y 352.0. The
        strip between the entry bar and the compact sheet holds 234.6px there,
        so the marks do not fit, even with no gap. Draw the artboard and its
        saved state `design/canvas/stories/failed/inspect` under the answer
        to `plans/follow-ups/selection-taller-than-sheet-strip.md`. Cal chose
        A on 2026-12-05: the pan puts the frame's label at the top of the
        strip, and the lower part of the marks stays under the sheet. At
        390 × 844 the canvas of both states now pans 13.0px, until the label
        meets the bottom of the entry bar. Their marks span y 100.0 to 339.0,
        and the compact sheet covers 4.4px of the size tag. From a phone of
        about 390 × 879 the marks fit, and at 390 × 884 the least pan moves
        them 11.0px.
        Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
- [x] Update the inventories and the READMEs next to the changed mockups. For
      a new or renamed saved state, update
      `tests/fixtures/design/inventory.json`,
      `tests/fixtures/design-library/browser-inventory.json`, and the two top
      bar snapshots of the nightly matrix under
      `crates/mokly-cli/tests/design_support/snapshots/`. For each sheet that
      changes its height, update the Phone sheet column of
      `docs/protocol/mokly-shell-canvas-inventory.md` and of
      `docs/protocol/mokly-component-design-inventory.md`. No saved state is
      new or renamed, so the two inventory files and the snapshots stay. Only
      the Phone sheet columns of the nine states that now draw the compact
      sheet change, and `examples/basic/design-library/README.md` names the
      new `design-canvas-pan.css`.
      Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
- [x] Update the **Location** and the **Background** of the item, and of each
      other follow-up item that names a redrawn artboard, such as
      [`plans/follow-ups/design-catalogue-rule-checks.md`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md).
      The item stays until Milestones 18 and 19 build the rule.
      Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
- [x] Run the mockup check named in `AGENTS.md`. Smoke-test the changed pages
      through `npm run dev`.
      Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show. The design calls of 2026-12-04 in "Phone and compact
      layout" record them, and the TODOs of item 144 in Milestones 18 and 19
      point to those calls.
      Branch: `calummoore/element-inspection-phone-sheet-mockups-ui49`.

Evidence: `.context/element-inspection/milestone-30/ledger.md`,
`design-calls.md`, the measurement files `measure-*.txt`, the pictures under
`before/` and `after/`, and the review folder
`.context/reviews/calummoore/element-inspection-phone-sheet-mockups-ui49/`.

## Milestone 18: Browse and Inspect in the shell

Tags: ui

Depends on: 6, 7, 17, 20, 26, 27, 30

Add the two modes to the shell: the switch, the split panel, the first mode,
and the canvas rules of each mode. Milestone 20 gives the frame's Inspect
state. Milestone 7 gives the canvas selection with its element rules, and
Milestone 21 gives its Escape rules, which the rules of each mode extend. This milestone also builds
Cal's answers of 2026-12-04 to items 127, 128, 129, and 144. Milestones 26 and
27 draw and state them first, and Milestone 30 draws item 144. It also builds
Cal's answer A of 2026-12-05 to item 148, which Milestone 30 draws.

- [x] Add the Browse tab before Inspect and Changes, under decisions 13's A
      and 22's A. Change `PanelTab` in
      `packages/ui/src/panel-tabs/panel-tabs.tsx`, the dock's names and glyphs
      in `packages/ui/src/canvas-dock/canvas-dock.tsx`, the store, and
      `packages/viewer/src/shell/right_panel.tsx`. The dock's Browse control
      draws an open eye (design call of 2026-12-03 in "Phone and compact
      layout").
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Update the cloud mockups that draw the viewer's panel:
      `docs/mockups/src/screens/product/viewer/published-panel.tsx`,
      `published-inspect.tsx`, and `published-workspace.tsx`, and their tests
      such as `docs/mockups/src/_tests_/viewer-ready-stage.spec.ts`. Moved
      from Milestone 16 on 2026-12-03, because the cloud drawings compose the
      package parts, which get the Browse tab in this milestone.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Split the panel in `packages/viewer/src/shell/workspace_panel.tsx`,
      `workspace_inspect.tsx`, and `target_panel.tsx`. Show no Inspect tab
      where Inspect would hold nothing. Milestone 19 adds the Layers tree at
      the top of Inspect.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Open Browse on a full page load, under decision 18's A. Select Inspect
      for a route that names an instance, and Changes for an honoured
      comparison intent.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Under decision 20's A, turn the frame's Inspect state on through the
      method that Milestone 20 adds while Inspect is selected, and off in
      Browse and Changes.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Apply option B of item 129,
      [the item `inspect-protection-during-replacement.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/inspect-protection-during-replacement.md). Keep a
      frame's page from taking input in Inspect until the frame's newest
      `inspect` call has applied the state. A mount without the optional
      `inspect` method takes input when it is ready. A loading frame in
      Inspect then takes no scrolling and no focus.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
  - [x] Change the canvas frame
        `packages/viewer/src/shell/canvas_live_frame.tsx` and the frame
        element of `packages/ui/src/preview-frame/preview-frame.tsx`. Add a
        browser spec with a slow replacement in Inspect.
        Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Apply option A of item 127,
      `plans/follow-ups/inspect-first-click-before-map.md`. In the Selection
      section, show the line `Loading element details…` as a plain note
      whenever the Layers head shows it: with nothing selected, with an
      instance selected, and with a frame of a variant set selected. It
      stands directly below the section's head in each state, so with
      nothing selected it stands above the hint "Click an element on a frame
      to inspect it.", which stays. The line starts, ends, and starts again
      as the section "Head" of `docs/protocol/mokly-viewer-layers.md` says.
      Component clicks keep working meanwhile. Milestone 19 shows the same
      state in the Layers head.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Apply option B of item 128,
      [the item `modified-click-explicit-target.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/modified-click-explicit-target.md). A modified or a
      middle click on a marked link opens the canonical URL in a new tab,
      whatever target the link requests. This holds for every explicit
      target: `_top`, `_parent`, and a named target. Today a modified or a
      middle click on a `_top` or `_parent` link takes the outer route
      transition. One on a named link asks `window.open` for the named
      context, with `noopener`. Under the HTML standard, the browser still
      looks up a window or frame of that name that the current tab can reach,
      and Chrome, Edge, and Safari reuse it. From a normal shell tab none is
      reachable, so a new tab opens, and that tab takes the link's name.
      Change the condition of `routeNavigation` in
      `packages/viewer/src/shell/frame_event_router.tsx`. The browser step of
      the last TODO checks it. Delete the item, and fix the links to it.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Apply option C of item 144,
      `plans/follow-ups/phone-selection-under-open-sheet.md`, to the sheet
      and the canvas of the compact layout. On a phone, when the reader
      selects in the open sheet, or opens the sheet over a selection, the
      canvas pans so that the selection's box, its tags, and the labels of
      its highlight depth stand above the sheet. A selection made in an
      expanded sheet first lowers the sheet to its compact height. The pan
      covers the open panel sheet in the Browse tab and in Inspect, under the
      call of the orchestrator of Milestone 27 of 2026-12-04 in "Design calls
      of Milestone 27". The section "Compact Layout" of
      `docs/protocol/mokly-shell-device-chrome.md` states the rule. The
      mockups of Milestone 30 draw it, and its last TODO records each problem
      that they show. The design calls of Milestone 30 in "Phone and compact
      layout" set where the pan puts the marks, keep the pan when the sheet
      expands or closes, and give a tap on the canvas no pan. A selection
      whose marks are taller than the strip between the entry bar and the
      compact sheet pans until the top of its name tag, or of a selected
      frame's label, meets the bottom of the entry bar, and the lower part
      of its marks stays under the sheet. Cal chose this answer A of
      `plans/follow-ups/selection-taller-than-sheet-strip.md` on
      2026-12-05, and the design call of that day in "Phone and compact
      layout" sets its anchor. Milestone 19 adds the rows of the Layers
      tree, and deletes both items.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
  - [x] Build the pan and the lowered sheet in the shell's compact layout.
        In this milestone, a selection in the open sheet comes from the
        sheet's own controls: the Variants of the Browse tab, and Inspect's
        instance list, whose selection scrolls the frame's page in
        `packages/viewer/src/shell/workspace_selection_view.tsx`. The pill and
        the dock open the sheet over a selection. The sheet keeps the heights
        of `packages/ui/src/floating-panel/floating-panel.css`, and the shell
        holds its expanded state in `packages/viewer/src/shell/sheets.tsx`.
        Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
  - [x] Add a browser spec at 390 × 844. After a selection in the sheet of
        the Browse tab and of Inspect, and after the pill opens the sheet over
        a selection, the selection's box and its tags stand 8px or more above
        the sheet. A selection in the expanded sheet lowers it to its compact
        height. A selection whose marks are taller than the strip, at
        390 × 844 or on a shorter phone, pans until the top of its name tag
        stands at the bottom of the entry bar.
        Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Apply the rules of each mode to the canvas selection of Milestone 7, as
      the table of the design section "Browse and Inspect" gives them. Keep
      today's scroll rules in every mode, under decision 19's A. Apply the
      highlight rule of decision 21's A, with the highlight labels: in
      Browse, every highlight only draws, and the frames stay in mode `off`.
      A label in an entry without an Inspect tab only draws. A label takes
      the clicks over its own area, also where it covers a page link, and
      every other click of Browse reaches the page (design calls of
      2026-12-03 in "Highlight components").
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Update the browser specs that name the tabs, such as
      `tests/browser/right_panel_tabs.spec.ts`, and the cloud app's test
      support `packages/app/src/_tests_/viewer/support.ts`, which reads the
      Inspect tab panel.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Update the shipped guides that name Inspect's head, Address row, tags,
      Variants, or Frames. Use the `external docs implementor`. The guides:
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
  - [x] `docs/guides/catalogue/browse.md`, `details.md`, `changes.md`, and
        `search-and-filters.md`
        Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
  - [x] `docs/guides/authoring/screens.md` and
        `docs/guides/authoring/collections-and-tags.md`
        Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
  - [x] `docs/guides/start/your-first-screen.md`
        Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.
- [x] Add browser specs. A link follows in Browse and not in Inspect, Enter
      selects in Inspect, and a modified or a middle click on a marked link
      opens a new tab in both modes. Under Cal's answer B of 2026-12-04 to
      item 128, one step of `tests/browser/browse_navigation_security.spec.ts`
      also clicks three links with a modifier. They are the `_top` and the
      `_parent` links of `tests/browser/navigation_fixture.ts`, and its named
      link `#named-link`, with `target="DetailsFrame"`, at
      `tests/browser/navigation_fixture.ts:30`. For `#named-link`, the step
      checks that the click requests `_blank` from `window.open`, as the
      existing steps of that spec check the arguments of `window.open`. A
      check that only waits for a new tab passes with today's router, because
      from a normal shell tab the browser opens a new tab for the name too.
      The `window.open` check fails with today's router in every browser.
      Branch: `calummoore/element-inspection-browse-and-inspect-62jf`.

Evidence: `.context/element-inspection/m18/` holds the ledger `ledger.md`, the
briefs under `prompts/`, the reports of the implementors and of the docs
implementor under `reports/`, with their 10-run counts, the logs under
`logs/`, and the screenshots under `screens/`.

## Milestone 19: The Layers tree

Tags: ui

Depends on: 7, 8, 17, 18, 21, 26, 27, 30

Show the Layers tree of option I at the top of Inspect, with the Layers model
of Milestone 21. The tree lives in Inspect, which Milestone 18 splits, so this
milestone follows Milestone 18. It also builds Cal's answers of 2026-12-04 to
items 123 and 127, on the canvas and in the tree's head, and to items 144
and 145. Milestones 26 and 27 draw and state them first, and Milestone 30
draws item 144. It also builds Cal's answer A of 2026-12-05 to item 148,
which Milestone 30 draws.

- [x] Add the tree to `@mokly/ui` under `packages/ui/src`, with kebab-case
      file names, from the mockups' design part. Rows indent 12px for each
      level from an 8px root inset, with one 1px guide for each ancestor
      level. A name never wraps or ends in an ellipsis. The tree's region
      scrolls sideways, a selection scrolls its row's start into view, and the
      row fills span the scroll width (design call of 2026-12-03 in "The
      Layers tree"). The design part `inspector/layers-tree` then renders the
      package tree, and its row in the library inventory and its text in
      `examples/basic/specs/design/library/README.md` follow.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Place it at the top of Inspect, above Selection, in its own scroll
      region, under decision 14's B. On a phone, the Inspect sheet holds the
      tree at its top and the details below it. Follow the mockups of
      Milestone 16 for the height and the width of the tree. A separator that
      the reader drags splits the height between the tree and the details,
      and the details scroll apart. The tree starts at two fifths of the
      panel's body, and the shell keeps the split for each origin. The sheet
      has no separator. Its tree takes up to two fifths of the sheet's body at
      each sheet height, and less while its open rows need less (design call
      of 2026-12-03 in "The Layers tree").
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Wire it in a container under `packages/viewer/src/shell`, with the
      following rules, the row hover, and the unavailable state. A selection
      also opens its own row, whatever its kind. A tree whose frame changes
      opens at its default depth, and a selection that clears on the same
      frame keeps each row as the reader left it. The head shows "Element
      details aren’t available for this frame." for a frame without element
      details, "No registered components are used in this view." above the
      element rows of a view without a registered component, and "Component
      inspection is unavailable for this view." for a frame that holds no
      page (design calls of 2026-12-03 in "The Layers tree").
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Wire the press and the hover of a component row to the row's `select`
      copy of the Layers model (`packages/viewer/src/shell/layers_rows.ts`).
      The press selects the instance with that copy, and it scrolls the
      frame's page to it with `scrollToCopy` in
      `packages/viewer/src/shell/copy_scroll.ts`. The hover outlines that
      copy. The test starts at a row press, with a later copy that holds no
      element, and checks the chosen copy and the scroll target.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Apply option A of item 127,
      `plans/follow-ups/inspect-first-click-before-map.md`, in the head. The
      head shows the line `Loading element details…` as a polite status,
      where the line "Element details aren’t available for this frame."
      stands. The line starts, ends, and starts again, and that other line
      replaces it, as the section "Head" of
      `docs/protocol/mokly-viewer-layers.md` says. Meanwhile the tree lists
      the component rows alone, and each row selects its component at once.
      When the check passes, the element rows join the tree. When the loading
      line ends without element details, the rows stay (design calls of
      2026-12-04 in "The Layers tree"). The model of Milestone 21 gives this
      state and these rows. This milestone builds the last part of the
      answer, so delete the item, and fix the links to it. The head and the
      Selection section take the line from one source, as the design call of
      2026-12-04 in "The Layers tree" on `Loading element details…` says.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Give the resting grip of the Layers separator a contrast of 3:1 or more.
      The section "Palette And Ownership" of
      `docs/protocol/mokly-viewer-appearance.md` sets this minimum for control
      graphics. The mockups' design part `inspector/layers-tree` draws the grip
      in `--cv-line-strong`. That colour is about 1.6:1 on the panel's surface
      in the light scheme and 1.8:1 in the dark one. Draw the resting grip in
      the control edge colour: `--cv-border-strong` in the mockups and
      `--chrome-control-edge` in the package tree. The section "Recorded
      Contrast" of `docs/protocol/mokly-viewer-palette.md` exempts only the
      catalogue's resting grip. Finding 104 of the Milestone 17 review deferred
      this fix.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Under decision 15's C, delete Inspect's Components section and the
      instance tree, and list them under "Replaced ways" with their
      consumers. The tree's head takes the count line and the waiting and
      unavailable states of the Components section. The built viewer never
      drew the highlight's nested focus, so this milestone builds it.
      Selecting a nested component focuses the highlight, which then draws
      that component and its siblings with their labels and dims the rest.
      Opening or closing a Layers row does not focus the highlight (design
      calls of 2026-12-03 in "Highlight components"). The labels and the tags
      take the places of Cal's answer C of 2026-12-04, as the next TODO says.
      Milestone 16 moves the mockups that draw the section, and Milestone 17
      moves its protocol pages. The other consumers:
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] `packages/ui/src/instance-tree/` and its tests
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] `packages/viewer/src/shell/workspace_instances.tsx` and
        `workspace_panel.tsx`, and their tests
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] `docs/guides/catalogue/details.md`, with the
        `external docs implementor`
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Apply option C of item 123,
      `plans/follow-ups/nested-highlight-tags-overlap.md`. The selection's name
      tag takes the place of the selected instance's label, so the two never
      cover each other. A label moves below its box when the box above it
      would hide the label. The rule holds for every label at every depth, as
      the mockups of Milestone 26 draw it and the design calls of 2026-12-04
      in "Highlight components" give it.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] Change the label places in
        `packages/viewer/src/shell/workspace_inspection_labels.tsx` and
        `packages/viewer/src/viewer/inspection_layer.tsx`. The highlight draws
        no label for the selected instance on the frame whose selection
        Inspect draws, above its box or moved below it. An instance with
        several copies has one label, at the copy whose box places it: the
        first copy that shows a box, which can be a later copy. Its place
        above and its place below use the boxes of that copy. That label gives
        way only when the reader selected that copy. Note of 2026-12-04: the
        pages name the copy whose box places the label, in place of "one
        label, at its first copy" of the Milestone 26 call. A label also draws
        no chip where the name tag of any selection, such as a selected
        element's or another copy's, overlaps the label at its own place,
        above its box or moved below it. The name tag keeps the canvas
        selection's place, and
        `packages/ui/src/canvas-selection/canvas-selection.css` keeps both
        tags. For the clamp that holds a label at the top edge of its label
        layer, apply Cal's answer B of 2026-12-04 to item 145: no clamp, as
        the TODO of item 145 below says. Add tests for these rules.
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Apply option B of item 145,
      `plans/follow-ups/highlight-label-clamp-has-no-rule.md`. No clamp holds
      a label at the top edge of its label layer. A label whose place lies
      beyond that edge leaves the view with its box. The label rule of the
      section "Frames Filter And Highlighting" of
      `docs/protocol/mokly-component-workspace-design.md` states it.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] Remove the top clamp of the shell's label overlay,
        `top: Math.max(0, top - 22)` in
        `packages/viewer/src/shell/workspace_inspection_labels.tsx`, and of
        the viewer's inspection layer,
        `top: Math.max(0, top - origin.top - 22)` in
        `packages/viewer/src/viewer/inspection_layer.tsx`. The answer names
        the top edge only, so the overlay's left clamp stays.
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] Add a test for each label layer with a box whose top lies less than
        22px below the top edge of the layer. The label then stands 22px
        above the box, beyond that edge.
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Apply option C of item 144,
      `plans/follow-ups/phone-selection-under-open-sheet.md`, to the rows of
      the Layers tree in the Inspect sheet. A press on a row in the open
      sheet is a selection in the sheet, so it takes the pan and the lowered
      sheet that Milestone 18 builds: an expanded sheet first lowers to its
      compact height, and the canvas pans so that the selection's box, its
      tags, and the labels of its highlight depth stand above the sheet. A
      selection whose marks are taller than the strip between the entry bar
      and the compact sheet pans until the top of its name tag, or of a
      selected frame's label, meets the bottom of the entry bar, under Cal's
      answer A of 2026-12-05 to
      `plans/follow-ups/selection-taller-than-sheet-strip.md`. The section
      "Compact Layout" of `docs/protocol/mokly-shell-device-chrome.md`
      states the rule, and the mockups of Milestone 30 draw it. The design
      calls of Milestone 30 in "Phone and compact layout" set where the pan
      puts the marks, keep the pan when the sheet expands or closes, and give
      a tap on the canvas no pan.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] Add a browser spec at 390 × 844 in which a row press in the expanded
        sheet lowers the sheet, and the selection's box and its tags stand
        8px or more above it. A row press on a selection whose marks are
        taller than the strip, at 390 × 844 or on a shorter phone, puts the
        top of its name tag at the bottom of the entry bar.
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
  - [x] Delete the item and
        `plans/follow-ups/selection-taller-than-sheet-strip.md`, and fix the
        links to them.
        Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Measure the tree on the example and with `npm run benchmark:large`.
      Save the numbers under `.context/element-inspection/`.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.
- [x] Add UI tests, and browser specs in Serve, in a static build, and with
      `postMessageAdapter`.
      Branch: `calummoore/element-inspection-layers-tree-m19-igr2`.

Evidence: `.context/element-inspection/m19/` holds the ledger `ledger.md`,
the briefs under `prompts/`, the reports under `reports/`, the logs under
`logs/`, the screenshots under `screens/`, and the benchmark under
`benchmark/`, with its numbers in `benchmark/summary.md`.

## Milestone 20: The frame's Inspect state

Depends on: 6, 17, 22, 27

Give the frame the part of the Inspect mode that only the frame can do, under
decision 20's A. This milestone adds its Inspect state message in this
branch, before the merge into `main`, so that the message lands with wire
version 6. Cal's answer A of 2026-12-03 to review finding 102 requires this:
after `main` takes the release window's new frame wire number, a later change
of the frame messages waits for the next release window, as
`docs/protocol/mokly-format-versions.md` says. It also builds Cal's answers of
2026-12-04 to items 121, 124, and 138. Milestone 27 states them first in the
frame pages.

- [x] Apply option D of item 121,
      `plans/follow-ups/usage-update-order-breaks-on-replacement.md`. In the
      state channel of `postMessageAdapter`, a newer call that replaces a
      waiting call of a usage update's group takes over its place.
      Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
  - [x] The channel keeps the waiting call at its place, with its group link.
        It takes the newer call's state and settle functions, and it resolves
        the replaced call's promise at once. A replacement outside a group
        keeps its newer place.
        Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
  - [x] So a usage update sends its stop, its highlight, and its subscription
        in that order. The order holds also while the stop waits for a pick
        request.
        Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
  - [x] Add one test through `postMessageAdapter` that holds a
        `pickElements(true)` reply. From a table of cases, the test replaces
        the stop, the highlight, and the subscription in turn. Check the order
        of the posted requests and the status of each call. Do not await a
        call that a regression can leave waiting, because a frame test has no
        time limit of its own.
        Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
- [x] Add the frame's Inspect state of decision 20's A to the shared
      runtime, the probe, and both adapters: an optional `MountedFrame`
      method, such as `inspect(on)`, and one wire message in version 6.
      While the state is on, the frame stops the default action of each
      unmodified primary press and click, and it still reports the click. A
      mount without the method, such as a version 5 or 4 session, keeps
      today's rule. In `postMessageAdapter`, send the state through the state
      channel of Milestone 22, as a kind of its own. Decision 19's A adds no
      scroll rule to the state.
      Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
- [x] Apply option B of item 124,
      `plans/follow-ups/inspect-state-propagation-undecided.md`. While the
      Inspect state is on, the frame also stops the propagation of each press
      and click that the state stops. It does so already for a click that a
      highlight or a pick takes. Test it in the shared runtime. Delete the
      item, and fix the links to it.
      Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
- [x] Apply option B of item 138,
      `plans/follow-ups/page-capture-listeners-precede-frame.md`. The frame
      listens on `window` in the capture phase, from the handshake on, for
      the press, the click, and the wheel. Its wheel stop is the immediate
      stop, as its click stop is. So only a capture listener on `window` that
      the page added before the frame began to listen hears such an input
      first. No wire message changes. The section "Input Listeners" of
      `docs/protocol/mokly-frame-canvas-input.md` states the rule, and the
      section "Presses And Clicks" of
      `docs/protocol/mokly-frame-inspect-state.md` links it.
      Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
  - [x] In the shared runtime, add the press listener and the click
        listeners, which call `activate`, of
        `packages/frame/src/probe/runtime.ts`, and the wheel listener of
        `packages/frame/src/probe/canvas_input.ts`, to `window` in place of
        the document. The wheel stop calls `stopImmediatePropagation` in
        place of `stopPropagation`, and its comment stays true. The click
        stops of highlights and picks move with the click listener, and so
        does the stop of item 124.
        Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
  - [x] Add a shared-runtime test with a page listener that the document
        gets while the page loads. Keep the built probe within the script
        budget that the last TODO of this milestone sets under decision 4,
        which `packages/frame/tests/probe_budget.test.ts` checks after
        `npm run build`. That TODO also regenerates the cloud contract
        fixtures, because the probe bytes change.
        Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.
- [x] Add frame tests, raise the probe budget under decision 4, and
      regenerate the cloud contract fixtures with `cargo xtask mokly-fixtures`.
      The probe grew from 18,220 to 18,473 bytes, so the budget is 18,688
      bytes. The fixtures carry a frozen viewer client, and
      `cargo xtask mokly-fixtures --check` reports that all 16 match, so no
      fixture changed.
      Branch: `calummoore/element-inspection-frame-inspect-state-jjan`.

Evidence: `.context/element-inspection/m20/` holds the briefs under
`prompts/`, the reports `frame-report.md` and `docs-report.md`, the Chromium
proof of the press and click stops in `pointerdown-proof.log` with its
control run, `fixtures-check.log`, and the orchestrator's checks in
`orchestrator-build.log` and `orchestrator-node.log`.
The review folder
`.context/reviews/calummoore/element-inspection-frame-inspect-state-jjan/`
holds the findings file and the reports and checks of review rounds 1 and 2.

## Milestone 21: The Layers model in the viewer

Depends on: 7, 17, 25, 27

Build the data of the Layers tree and the rules of decisions 16's B and 17's
C. This milestone changes no component of `@mokly/ui`. It also builds Cal's
answers of 2026-12-04 to items 125, 126, 127, and 142, and the Layers part of
his answer to item 130, in the viewer's model. It builds four design calls of
2026-12-04 too. The call on the outline of a copy changes only the boxes that
the viewer gives the canvas selection. Call 2 of the orchestrator of this
plan, option D of [`text-only-copies-lack-a-target.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/text-only-copies-lack-a-target.md), gives
the copy of a click when no copy holds the clicked element. The label call
keeps the copy at whose box a clicked highlight label stands. The route call
of the orchestrator of Milestone 27 gives a route the copy that shows after
the selection, with no scroll of the frame's page. "Design calls of Milestone
27" records the last three calls. Milestone 27 states these rules first.

- [x] Apply the holding component of decision 16's B and the Escape of
      decision 17's C in `packages/viewer/src/shell/canvas_selection.ts`.
      From a nested component, Escape selects the component that holds it,
      and from an outermost component, it clears the selection. The usage
      ranges give the holding component, so the rule needs no map.
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
- [x] Build the Layers model in `packages/viewer/src/shell`. Its rows come
      from the map, the region table, and the usage, and they nest as the
      elements nest on the page, under decision 16's B. A slot row names the
      slot and the region that wrote the content. A frame without element
      details gets component rows only, nested as the usage ranges nest on
      the page. The model gives the default depth, the path of a selection,
      and the head's count line and states of decision 15's C. It reads the
      map that Milestone 7 loads when the frame first shows in Inspect. The
      default depth opens only the element rows that hold an outermost
      component, and rows inside a component that the reader opens follow
      the same rule. A selection also opens its own row, whatever its kind.
      A tree whose frame changes opens at its default depth, and a selection
      that clears on the same frame keeps each row as the reader left it.
      The head's states add the empty line of a view without a registered
      component and the unavailable line of a frame that holds no page
      (design calls of 2026-12-03 in "The Layers tree").
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
- [x] Apply option B of item 125,
      [`layers-region-without-elements.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-region-without-elements.md). The row of a region
      that holds no element stands at the place that the map of Milestone 25
      records for it. Such a region is, for example, an instance that renders
      nothing or only text, or a slot that holds only text. The place is the
      region's parent element and its position among the children of that
      parent, and rows at one place keep region order. A region inside
      another region that holds no element stands under that region's row,
      as the section "Rows" of `docs/protocol/mokly-viewer-layers.md` says.
      Delete the item, and fix the links to it.
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
- [x] Apply option D of item 126,
      [`layers-instance-copies-selection.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md). When one instance
      renders in several places, the selection keeps the instance key and
      keeps the chosen copy beside it.
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] A row gives its copy. A canvas click gives the copy that holds the
        clicked element. A row and a click on a frame without element details
        take the first copy. A route takes the first copy that shows a box,
        with no scroll, and `scrollToInstance` the copy that its scroll
        brings into view, under Cal's answer B of 2026-12-04 to item 142, as
        its TODO below says. A component click before the frame's
        runtime check passes carries no element, so it takes the first copy
        too, and so does a row then (design call of 2026-12-04 in "Design
        calls of Milestone 27").
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] The marked row, the opened path, the outlines, the scroll, and
        Escape use that copy. Props, Used by, and the host events keep the
        key. No frame message changes.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Apply the design call of 2026-12-04 on option D of
        [`text-only-copies-lack-a-target.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/text-only-copies-lack-a-target.md) in "Design calls
        of Milestone 27". When no copy holds the clicked element, a click
        gives the first copy that lies directly in that element: a copy whose
        nearest enclosing element is that element. The parents of the map
        give that element, and for a copy that holds no element, the place
        that the map of Milestone 25 records for the copy. Else the click
        gives the first copy. The hover outline shows the copy that a click
        there would give. A later copy that holds no element scrolls to the
        element beside its recorded place, else to the parent element of that
        place. Choose the side of "beside", and test it, under the call of the
        orchestrator of Milestone 27 of 2026-12-04 in "Design calls of
        Milestone 27". No frame message changes.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Apply the design call of 2026-12-04 on a highlight label in "Design
        calls of Milestone 27". A highlight label carries the id of the range
        whose box places it, and a label click keeps that copy as the chosen
        copy. A viewer test covers a key whose first range has no box.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Apply the design call of 2026-12-04 in "Design calls of 2026-12-04".
        The outline and the size tag of a selected instance use the boxes of
        the chosen copy's range. These boxes come from the boundary list that
        `packages/viewer/src/shell/instance_box_model.ts` reads. A selected
        copy shows no padding redline.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Add a viewer test for the second case of the orchestrator's call 8
        of 2026-12-04 in "Design calls of Milestone 27": on a variant set, an
        instance that leaves its frame's ready usage clears, and its frame
        stays selected. Today only the first case, a frame replacement on a
        variant set, has a test, at
        `packages/viewer/tests/canvas_selection.test.ts:77-89`.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Delete the item,
        [`instance-copies-share-one-outline.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/instance-copies-share-one-outline.md), and
        [`text-only-copies-lack-a-target.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/text-only-copies-lack-a-target.md), and fix the
        links to them.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
- [x] Apply option A of item 127,
      `plans/follow-ups/inspect-first-click-before-map.md`. The model gives the
      head's pending state, which says that element details are loading. The
      state starts, ends, and starts again, and the line "Element details
      aren’t available for this frame." replaces it, as the section "Head" of
      `docs/protocol/mokly-viewer-layers.md` says. Meanwhile the model gives
      the component rows alone, nested as the usage ranges nest, and with
      nothing selected every component row stands closed. When the check
      passes, the element rows join. Each row that the reader opened stays
      open, and the element rows open at the default depth and on the
      selection's path. When the state ends without element details, the rows
      stay (design calls of 2026-12-04 in "The Layers tree"). Milestone 19
      shows it in the head and deletes the item.
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
- [x] Apply option B of item 130,
      [`page-change-after-check-stops-element-clicks.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/page-change-after-check-stops-element-clicks.md), in
      the Layers model. Milestone 7 runs the runtime check again after each
      `geometry` event of a frame that shows in Inspect. When that check
      fails, such as after a page script adds an element, the frame is a frame
      without element details until a check passes again. The model then
      gives the component rows alone, nested as the usage ranges nest, with
      the head's line "Element details aren’t available for this frame."
      When a later check passes, the element rows join again. The section
      "Frames Without Element Details" of `docs/protocol/mokly-viewer-layers.md`
      states the rule.
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Add a viewer test of the model with a failed check after a passed
        one, and a later check that passes.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
- [x] Apply option B of item 142,
      [`route-copy-differs-from-scrolled-range.md` at commit `a203ab735`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/route-copy-differs-from-scrolled-range.md), under the
      call on the copy of a route of the orchestrator of Milestone 27 of
      2026-12-04 in "Design calls of Milestone 27". A route selects its
      instance with no scroll of the frame's page, and its chosen copy is the
      first copy whose range shows a box in the frame's first boundary list
      after the selection, else the first copy. The host's `scrollToInstance`
      on the selected instance moves the chosen copy to the copy that its
      scroll brings into view: the first copy whose range shows a box in the
      frame's first boundary list after the scroll, else the first copy. A
      call that names another instance leaves the selection as it is. No
      frame message changes. The section "Chosen Copy" of
      `docs/protocol/mokly-viewer-instance-copies.md` states the rule.
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Build it for a route, such as the route of a Used by link that
        `usageHref` of `packages/viewer/src/shell/workspace_usage.tsx` gives,
        and for `scrollToInstance` of `packages/viewer/src/host/types.ts`.
        Until that boundary list comes, a route keeps the first copy, and
        `scrollToInstance` keeps the chosen copy. A route keeps its selection
        with no scroll of the frame's page, as `routeSelection` of
        `packages/viewer/src/shell/canvas_selection_frames.ts` selects it
        today, so the rule adds no scroll. The host's `select` selects no
        instance, because `ViewerSelection` holds none.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Add viewer tests. A route to a key whose first copy shows no box,
        while a later copy shows one, keeps that later copy. A
        `scrollToInstance` call on the selected instance, whose first copy
        shows no box after the scroll while a later copy shows one, moves the
        chosen copy to that later copy.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.
- [x] Add viewer tests for the Layers model, for the rules of decisions 16's
      B and 17's C, and for the answers of 2026-12-04 above.
      Branch: `calummoore/element-inspection-layers-model-m21-ekdl`.

## Milestone 22: Frame answers of 2026-12-03

Depends on: 6

Apply Cal's answers of 2026-12-03 to findings 95, 99, and 100 of the
Milestone 6 review. Each change goes into wire version 6, which Milestone 6
gave the element messages, in this branch, before the merge into `main`. Cal's
answer A to finding 102 sets that rule in
`docs/protocol/mokly-format-versions.md`.

- [x] Finding 95, option A, in the shared runtime: hover and click report
      `element` only when the page at the event still matches the last
      runtime check that passed. A mount with no passed check reports no
      `element`. A pick still stops a click on any numbered hit, as
      Milestone 14 requires. Change the rule "Element Under The Pointer" of
      `docs/protocol/mokly-frame-elements.md`. Correct the claims that a
      runtime check covers a consumer script that changes the page: at
      `docs/protocol/mokly-element-map.md:48-53`, in the section "Runtime Check"
      of the frame elements page, and in the design sections "The parse
      check" and "Frames" of this plan. Add the regression test of the banner case: a button's
      click handler removes a banner that stood before the button, so the
      click reports no `element`, and no request measures the neighbouring
      link. Update the tests that expect `element` before a check passes.
      Delete `plans/follow-ups/frame-element-event-checks-its-document.md`.
      Branch: `calummoore/element-inspection-frame-answers-m22-apng`.
- [x] Finding 100, option C: one bounded delivery path sends a measured list
      in parts, and the adapter checks the complete count and order before
      it returns the list. Element lists and instance lists use the same
      path, so both adapters return every list that the contract allows.
      The transport matches the parts to one request and holds its slot
      until the last part. Earlier sessions keep one reply under the
      message cap. Update `docs/protocol/mokly-frame-probe-wire.md` and the
      frame elements page. The test of finding 97,
      `packages/frame/tests/probe_element_oversize.test.ts`, then checks the
      parts, not a `limit`. Delete
      `plans/follow-ups/frame-element-lists-exceed-message-cap.md` and
      `plans/follow-ups/frame-instance-lists-exceed-message-cap.md`.
      Branch: `calummoore/element-inspection-frame-answers-m22-apng`.
- [x] Finding 99, option G: a state channel in `postMessageAdapter` keeps
      the wanted element pick, instance highlight, and subscription. It
      sends at most one request of each kind at a time, and it sends the
      newest wanted state when a reply comes. A call that a newer state
      replaces before it goes out settles without being sent. Change the
      settle rule of `highlight` and `pickElements` in
      `docs/protocol/mokly-frame-adapter.md` and in the frame elements page.
      The channel also covers the viewer's highlight clears of other frames,
      which the viewer drops today. Delete
      `plans/follow-ups/frame-state-changes-wait-for-request-slots.md` and
      `plans/follow-ups/viewer-drops-failed-highlight-clears.md`.
      Branch: `calummoore/element-inspection-frame-answers-m22-apng`.
  - [x] Design call (2026-12-03): while 16 requests wait, a request of the
        channel waits for the next reply that frees a slot, and it takes
        that slot before any new read. This holds for each kind, the
        Inspect state of Milestone 20 included, so no state change gets
        `limit`. The call is the slot rule of option G as the message to Cal
        of 2026-12-02 described it: "it sends only the newest wanted state
        when a slot frees up". Reason: it meets the goal of option G and
        changes no rule.
        Reserved slots would reject reads earlier, and slots above the 16
        would change the wire's limit, so each of those would need Cal's
        answer. Add a test with 16 waiting reads and a state change.
        Branch: `calummoore/element-inspection-frame-answers-m22-apng`.
- [x] Raise the probe budget under decision 4, regenerate the cloud contract
      fixtures with `cargo xtask mokly-fixtures`, and add tests for each
      answer.
      Branch: `calummoore/element-inspection-frame-answers-m22-apng`.
- [x] Keep each changed protocol page under the 250-line cap.
      `docs/protocol/mokly-frame-probe-wire.md` has 243 lines and
      `docs/protocol/mokly-frame-adapter.md` has 239, so split a page that
      passes the cap.
      Branch: `calummoore/element-inspection-frame-answers-m22-apng`.
- [x] For each item that this milestone deletes, fix the links to it in
      `plans/`, `docs/`, and every `README.md`, and keep the **Related**
      lines of the other items true.
      Branch: `calummoore/element-inspection-frame-answers-m22-apng`.

Evidence: `.context/element-inspection/m22/` holds the ledger, the reports of
each part under `part1/` to `part3/` and `docs-part1/` to `docs-part3/`, and
the orchestrator's checks under `orchestrator/`.

## Milestone 23: Link test helper

Depends on: none

Apply Cal's answer C of 2026-12-03 to the link test floors follow-up. Cal
approved the floor of one, which replaces the floor of 101 protocol links in
the gate.

- [x] Add one helper to `tests/markdown_links.test.ts` that asserts each
      failure list first, then a floor of one checked link or path of each
      kind. Use it in both repository tests: "local links and site routes
      resolve and anchors match GitHub headings" and "follow-up paths in
      Related and Previous examples fields resolve". The floor
      `protocolLinks > 100` becomes a floor of one. The Rust fixture
      `prepare` in `xtask/tests/cli/markdown_tests.rs` then writes one
      protocol coverage file in place of 101. Delete the link test floors
      follow-up and fix the links to it.

## Milestone 24: Shared merge step sentence

Depends on: none

Apply Cal's answer B of 2026-12-03 to
[`merge-step-misses-moved-pointers.md`](https://github.com/mokly-ai/mokly/blob/949e2ccf992860633bd42a6c3be7f7c823b6733a/plans/follow-ups/merge-step-misses-moved-pointers.md). The change is in the
shared skills repository `Firna-AI/skills`, not in this repository.

- [x] Open a pull request to `Firna-AI/skills` that adds one sentence to the
      section "After each merge commit" of the `git-merge` skill. The
      sentence asks the agent to list, by hand, the lines of the branch's
      own text that point at a file that the merge changed, and to check
      each one. The branch's own text is each line under `plans/`, under
      `docs/`, or in a `README.md` that the branch changed.
      Firna-AI/skills#115 merged on 2026-12-04. Branch:
      `calummoore/skills-merge-step-checks-moved-line-nki6`.
- [x] When that pull request merges, delete
      `plans/follow-ups/merge-step-misses-moved-pointers.md` in this branch,
      and fix the links to it. When it has not merged at Milestone 12,
      record answer B and the open pull request in the item, keep the item,
      and tell Cal.
      Done on 2026-12-04. Branch: `calummoore/json-data-views-mm0d`.

## Milestone 26: Mockups of the answers of 2026-12-04

Tags: mockup

Depends on: none

Draw Cal's answers of 2026-12-04 that change a screen. They are the places of
the highlight labels and of the selection's tags, and the pending state of
element details. The item numbers are those of Cal's answers, and each TODO
names its follow-up item.

- [x] Apply option C of item 123,
      `plans/follow-ups/nested-highlight-tags-overlap.md`. The selection's name
      tag takes the place of the selected instance's label, so the two never
      cover each other. A label moves below its box when the box above it
      would hide the label. The rule holds for every label at every depth.
      Branch: `calummoore/element-inspection-mockups-m26-5o23`.
  - [x] Draw it on the highlight artboards in both viewports, such as
        `design/canvas/layers/default/highlight-nested`. Change the mockups'
        highlight and selection parts:
        `examples/basic/specs/design/canvas/layers/parts/highlight.tsx`,
        `examples/basic/specs/design/components/parts/highlight.tsx`,
        `examples/basic/specs/design/library/canvas/selection.view.tsx`, and
        `examples/basic/design-library/canvas/selection.css`. Under the design
        calls of 2026-12-04, the selection part and
        `canvas/layers/parts/highlight.tsx` needed no change, and these parts
        under `examples/basic/specs/design` changed instead:
        `components/parts/highlight.tsx` with the new
        `components/parts/label_places.ts`, `parts/depicted_view.tsx`,
        `canvas/parts/stage.tsx` with the new `canvas/parts/stage_frame.tsx`,
        and `canvas/parts/frame_labels.tsx`.
        Branch: `calummoore/element-inspection-mockups-m26-5o23`.
  - [x] Before this answer, the phone frame of
        `design/canvas/layers/default/highlight-nested`, Mobile · Light,
        showed three overlaps. The name tag covered the label
        `Action · primary`. The label `Action · secondary` covered the selected
        Action, and the size tag covered the second Action. Save a picture of
        that phone frame with the new places under
        `.context/element-inspection/milestone-26/`.
        Branch: `calummoore/element-inspection-mockups-m26-5o23`.
  - [x] Update the **Location** and the **Background** of the item for the new
        mockup places. The item stays until Milestone 19 builds the places in
        the viewer, because only the viewer's places end its problem.
        Branch: `calummoore/element-inspection-mockups-m26-5o23`.
- [x] Apply option A of item 127,
      `plans/follow-ups/inspect-first-click-before-map.md`. Component clicks
      work at once. The Layers head and the Selection section show that
      element details are loading until the frame's runtime check passes.
      Draw this pending state as new saved states under `design/canvas/layers`,
      in both viewports. Write its copy under the copy rules of the
      `product-ui` skill.
      Branch: `calummoore/element-inspection-mockups-m26-5o23`.
- [x] Add the new saved states to `tests/fixtures/design/inventory.json`,
      `tests/fixtures/design-library/browser-inventory.json`, and the two top
      bar snapshots of the nightly matrix under
      `crates/mokly-cli/tests/design_support/snapshots/`.
      Branch: `calummoore/element-inspection-mockups-m26-5o23`.
- [x] Run the mockup check named in `AGENTS.md`. Smoke-test the changed pages
      through `npm run dev`.
      Branch: `calummoore/element-inspection-mockups-m26-5o23`.
- [x] Update the READMEs next to the changed mockups.
      Branch: `calummoore/element-inspection-mockups-m26-5o23`.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show. Milestone 27 runs in its own workspace, so its additions
      go to its orchestrator, not into this branch.
      Branch: `calummoore/element-inspection-mockups-m26-5o23`.

Evidence: `.context/element-inspection/milestone-26/ledger.md`, `reports/`,
`highlight-nested-mobile-light.png`, the screenshots under
`.context/element-inspection/milestone-26/screenshots/`, and the review folder
`.context/reviews/calummoore/element-inspection-mockups-m26-5o23/`.

## Milestone 27: Documentation of the answers of 2026-12-04

Depends on: none

Write the requirements of Cal's answers of 2026-12-04 that the frame, the
shell, and the viewer build. Each changed page whose behaviour is not built
yet starts with a status line, or widens its status line. The line links the
milestone that builds each part. Milestone 25 writes the pages of the map
format and of the alignment with its code. Milestone 28 writes the paths page
with its code.

Under Cal's answer B to item 113, a page states a recorded change of a
requirement at once. So this milestone does not wait for the mockups of
Milestone 26. Its TODOs for items 123 and 127 state the rules of the answers.
Its TODO "After Milestone 26 merges" takes the places, the copy, and the saved
states of the Milestone 26 mockups. Its last content TODO states Cal's later
answers of 2026-12-04 to items 130, 137 to 142, 144, and 145.

- [x] Apply option D of item 121,
      `plans/follow-ups/usage-update-order-breaks-on-replacement.md`. In
      `docs/protocol/mokly-frame-adapter-cross-origin.md`, section "State
      Channel", state that a usage update sends its stop, its highlight, and
      its subscription in that order. The order holds also while the stop
      waits for a pick request. A newer call that replaces one of them takes
      over its place, as an exception to the call order of the slots. The
      status line links Milestone 20.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option B of item 124,
      `plans/follow-ups/inspect-state-propagation-undecided.md`. In
      `docs/protocol/mokly-frame-inspect-state.md`, section "Presses And
      Clicks", state that the frame also stops the propagation of each press
      and click that the Inspect state stops. The status line links
      Milestone 20.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Lines that the checks found under the same answer: the press rule of
        `docs/protocol/mokly-frame-canvas-input.md`, section "Scroll And
        Press", and the summary of `docs/protocol/mokly-frame-adapter.md`,
        section "Inspect State", name the propagation too.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option D of item 126,
      [`plans/follow-ups/layers-instance-copies-selection.md`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-instance-copies-selection.md). State that the
      selection keeps the chosen copy beside the instance key. The pages are
      `docs/protocol/mokly-viewer-layers.md`, sections "Rows" and "Pointer And
      Keys", and `docs/protocol/mokly-viewer-selection-canvas.md`. The status
      lines link Milestone 21. The rules:
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] A row gives its copy, and a canvas click gives the copy that holds the
        clicked element. A route, a host call, and a frame without element
        details take the first copy. A component click before the frame's
        runtime check passes carries no element, so it takes the first copy
        too.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The marked row, the opened path, the outlines, the scroll, and Escape
        use the chosen copy. Props, Used by, and the host events keep the key.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Apply the design call of 2026-12-04 in "Design calls of 2026-12-04".
        The section "Selected Instance" of the canvas selection page states
        the box of a selected copy. The outline and the size tag use the boxes
        of the chosen copy's range, and a selected copy shows no padding
        redline.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Lines that the checks found under the same answer: the rule lives in
        the new section "Instance Copies" of the canvas selection page. The
        section "Open Rows" of the Layers page opens the path and marks the
        row of the chosen copy, and the section "Escape And Hover" of
        `docs/protocol/mokly-viewer-element-selection.md` steps up from the
        chosen copy.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Apply the design calls of 2026-12-04 in "Design calls of Milestone
        27". Before the runtime check passes, a row gives the first copy. A
        selection through a highlight label keeps the copy at whose box the
        label stands. The section "Instance Copies" states both, and the
        Layers page links it.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option A of item 127,
      `plans/follow-ups/inspect-first-click-before-map.md`. State the pending
      state of element details. Component clicks work at once. The Layers head
      and the Selection section show that element details are loading until
      the frame's runtime check passes. The status lines link Milestones 18,
      19, and 21. The pages:
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] `docs/protocol/mokly-viewer-element-selection.md`, section "Maps".
        Its decision of 2026-12-03 then no longer promises that the first
        click outside every component selects its element.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] `docs/protocol/mokly-viewer-layers.md`, section "Head", and
        `docs/protocol/mokly-component-inspector-design.md`, section
        "Selection".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The end of the line follows the design call of the Milestone 26
        orchestrator of 2026-12-04, which the orchestrator of this plan
        accepted. The line ends when the frame has element details, or has
        none for any listed reason, and a later read shows it again.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Lines that the checks found under the same answer: the section
        "Clicks" of the element selection page, the `element` of hover and
        click events, which is null before the runtime check passes, in
        `docs/protocol/mokly-viewer-element-host-features.md`, section
        "Events", and the status line of the inspector design, which names
        the line of a frame without element details under Milestone 8.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option B of item 128,
      [the item `modified-click-explicit-target.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/modified-click-explicit-target.md). In
      `docs/protocol/mokly-navigation.md`, section "Enhanced Navigation And
      Safe Degradation", state the rule. A modified or a middle click on a
      marked link opens the canonical URL in a new tab. This holds also for a
      link with an explicit `_top` or `_parent` target. Give the page a status
      line that links Milestone 18. Keep the section "Forwarded Activations"
      of `docs/protocol/mokly-frame-link-navigation.md` as it is.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Correct the plan passages that repeat the design call of 2026-12-02
        in "The canvas in each mode". They are the Browse cell and the Inspect
        cell of the row of a modified or middle click in its table. They also
        include the bullet "The calls above still hold in the Inspect state"
        of "How the frame stops links in Inspect". Each passage then covers a
        link with an explicit `_top` or `_parent` target. The reason of the
        call names Cal's answer B of 2026-12-04. The fourth passage, the last
        TODO of Milestone 18, names the rule since 2026-12-04.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option B of item 129,
      [the item `inspect-protection-during-replacement.md` at commit `5b4b0ed83`](https://github.com/mokly-ai/mokly/blob/5b4b0ed83a84e57bdcaceaec12d5c54e1a8ace89/plans/follow-ups/inspect-protection-during-replacement.md). In
      `docs/protocol/mokly-viewer-selection-canvas.md`, section "Clicks By
      Tab", state the rule. The viewer keeps a frame's page from taking input
      in Inspect until the frame's newest `inspect` call has applied the
      state. A mount without the optional `inspect` method takes input when it
      is ready. A loading frame in Inspect then takes no scrolling and no
      focus. Link the rule from the section "State" of
      `docs/protocol/mokly-frame-inspect-state.md`. Check the wheel and focus
      rules of `docs/protocol/mokly-shell-canvas-stage.md`, section "Active
      Frame", against it. The status lines link Milestone 18.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Lines that the checks found under the same answer: the wheel rule of
        `docs/protocol/mokly-shell-canvas-stage.md`, section "Pan, Zoom And
        Fit", the wheel bullet of "Clicks By Tab", and the active frames of
        `docs/protocol/mokly-shell-device-chrome.md`, section "Compact
        Layout".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Apply the design call of 2026-12-04 in "Design calls of Milestone
        27". Over a frame whose page the hold keeps from input, the wheel
        pans and a pinch zooms, as over an inactive frame, and a press or a
        click changes nothing. The canvas stage page states it.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option C of item 123,
      `plans/follow-ups/nested-highlight-tags-overlap.md`. State the places of
      the labels and the tags, as Cal's answer gives them. The selection's
      name tag takes the place of the selected instance's label. At every
      depth, a label moves below its box when the box above it would hide the
      label. The status lines link Milestone 19. The pages:
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] `docs/protocol/mokly-component-explorer.md`, section "Highlight
        Components", whose sentence on the places at the nested depth
        changes.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The label rule of `docs/protocol/mokly-component-workspace-design.md`,
        section "Frames Filter And Highlighting", and the tags of
        `docs/protocol/mokly-viewer-selection-canvas.md`, section "Selected
        Instance".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The name tag and the size tag keep their places, under the design
        call of the Milestone 26 orchestrator of 2026-12-04, which the
        orchestrator of this plan accepted. Cal's decision stands once, in
        the label rule, which also takes the 22px place of a label from the
        explorer.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option B of item 125,
      [`plans/follow-ups/layers-region-without-elements.md`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-region-without-elements.md). In
      `docs/protocol/mokly-viewer-layers.md`, section "Rows", state the place
      of the row of a region that holds no element. Such a region is an
      instance that renders nothing, or a slot that holds only text. The row
      stands at the place that the map records for the region: its parent
      element and its position among the children of that parent. The status
      line links Milestone 21. While Milestone 25 is open, the line also links
      Milestone 25, which adds that record to the map page.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Apply option B of item 113,
      `plans/follow-ups/protocol-pages-lag-recorded-calls.md`, to this plan's
      own recorded call. State the control render map of the design call on
      review item 80 of the core maps branch. The section "Design calls of the
      core maps review" records that call. The item stays until the two pull
      requests of its rule merge.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] In `docs/protocol/mokly-component-controls.md`, section "Rendering
        Boundary", the render keeps its element map as a file of its preview
        bundle, and its response carries no map. The viewer reads that file
        under the load rule of `docs/protocol/mokly-element-map.md`, section
        "Reads".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] `docs/protocol/mokly-element-map-routes.md` states the same delivery.
        The status lines of both pages link Milestone 7.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Lines that the checks found under the same call: the memory budget of
        "Request And Lifecycle Rules" counts the map file. That section moved
        to `docs/protocol/mokly-component-control-requests.md` for the
        250-line cap, and the status line of that page links Milestone 7 too.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] After Milestone 26 merges into `calummoore/json-data-views-mm0d`, merge
      that branch. Then bring the pages of items 123 and 127 in line with its
      mockups and its design calls.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The places of the labels and the tags, and the copy of the pending
        state of element details.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The pages that list the Canvas artboards, such as
        `docs/protocol/mokly-shell-canvas-inventory.md`, and the artboard
        table of the inspector, now in
        `docs/protocol/mokly-component-inspector-mockups.md`, section
        "Artboards". They list the new saved states of Milestone 26.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Each item 127 TODO of Milestones 18, 19, and 21 links the section
        "Head" of the Layers page, `docs/protocol/mokly-viewer-layers.md`,
        and restates no start, end, or restart of the loading line. The
        design bullet "Delivery" keeps Cal's dated words, and adds the
        accepted end with the same link.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The two accepted design calls of the Milestone 26 orchestrator, the
        end of the loading line and the places of the name tag and the size
        tag, get decision lines on the pages, with the reasons that the merged
        design calls record.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The decision line for the end of the loading line states the rule of
        the section "Head" of the Layers page, not a list of reasons: the
        line ends when the read of the map and any runtime check after it
        settle, whatever the result. A list of reasons can leave out an
        outcome, such as a failed read that a later read can fix.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Where the pages state the design calls of Milestone 26 on the label
        of an instance with copies, they name the copy whose box places the
        label, not "the first copy". This holds also in the rule on when that
        label gives way.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Lines that the checks found under the same calls: the Layers page
        split for the 250-line cap, and
        `docs/protocol/mokly-viewer-layers-layout.md` took "Place And Size"
        and "Indent And Width", which keep their headings with a pointer.
        `docs/protocol/mokly-viewer-selection.md` links the variant set rule
        of the orchestrator's call 8. The pages state the orchestrator's
        calls 2 and 8, and the plan records them in "Design calls of
        Milestone 27".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] State Cal's later answers of 2026-12-04 to items 130, 137 to 142, 144,
      and 145, each by its recommendation. Each page gets a decision line and
      a status line that links the milestone that builds the rule. Milestones
      7, 8, 18 to 21, and 30 hold the build TODOs, and each item says that
      Cal answered it.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Items 130 B and 140 C: the runtime check runs again after each
        `geometry` event of a frame that shows in Inspect, and during an
        element pick. The sections "Maps" of
        `docs/protocol/mokly-viewer-element-selection.md`, "Frames Without
        Element Details" of `docs/protocol/mokly-viewer-layers.md`, and
        "Element Pick" of `docs/protocol/mokly-viewer-element-host-features.md`
        state it.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Item 137 E, with the path of A: the routes page
        `docs/protocol/mokly-element-map-routes.md` states the path of a
        control preview's map, and the section "Rendering Boundary" of
        `docs/protocol/mokly-component-controls.md` keeps the delivery rules
        and links it. Each rule says "the frame's map" and links the section
        "Reads" of `docs/protocol/mokly-element-map.md`, which Milestone 25
        owns.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Item 138 B: the frame's listeners on `window`, in the new subsection
        "Input Listeners" of `docs/protocol/mokly-frame-canvas-input.md`.
        The pages of the Inspect state, the frame elements, and the frame
        adapter link it.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Item 139 C: while a host listens to hover or click, the viewer reads
        the map and runs the check of each frame that shows, under "Maps" of
        the element selection page. The section "Events" of the host features
        page and `docs/protocol/cloud/catalogue-hosting.md` link the rule.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Item 141 A: the click rule in the section "Clicks" of the element
        selection page, and the hover outline in "Escape And Hover".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Item 142 B: the copy of a route and of the host's `scrollToInstance`,
        in the section "Chosen Copy" of
        `docs/protocol/mokly-viewer-instance-copies.md`, under the route call of
        the orchestrator of Milestone 27 in "Design calls of Milestone 27".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Item 144 C: the pan above the open panel sheet, in the section
        "Compact Layout" of `docs/protocol/mokly-shell-device-chrome.md`,
        under the sheet call of the orchestrator of Milestone 27 in "Design
        calls of Milestone 27".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Item 145 B: no clamp holds a label, in the label rule of
        `docs/protocol/mokly-component-workspace-design.md`.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The plan: its status line, the build TODOs, Milestone 30, the
        summaries of Milestones 7, 18 to 21, and the call of the orchestrator
        of this plan on "Reads" in "Design calls of Milestone 27". Two new
        items hold the cases that the answers leave open, and wait for Cal:
        `plans/follow-ups/page-change-outside-inspect-skips-check.md` and
        `plans/follow-ups/selection-taller-than-sheet-strip.md`.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Lines that the checks found under the same answers: the hover rule
        of "Escape And Hover", the end of a pick in "Element Pick", the
        sentence on a later check in "Runtime Check" of
        `docs/protocol/mokly-frame-elements.md`, the pointer to the pan in
        "Pointer And Keys" of the Layers page, the status line of
        `docs/protocol/mokly-frame-adapter.md`, the reason of the decision on
        `highlight-nested-closed` in
        `docs/protocol/mokly-component-inspector-mockups.md`, the links to
        "Chosen Copy" in `docs/protocol/mokly-viewer-selection-presentation.md`,
        and notes of 2026-12-04 beside the design lines of this plan that the
        answers change.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Keep each changed protocol page under the 250-line cap, and split a page
      that passes it. Keep each heading that another page or a README links.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] Four pages split off and joined `docs/protocol/README.md`:
        `docs/protocol/mokly-component-control-requests.md`,
        `docs/protocol/mokly-viewer-element-host-features.md`,
        `docs/protocol/mokly-component-inspector-mockups.md`, and
        `docs/protocol/mokly-viewer-selection-presentation.md`. Each page that
        they continue keeps each heading that another file links, with a
        pointer to the new page.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] `docs/protocol/mokly-viewer-instance-copies.md` took the section
        "Instance Copies" of `docs/protocol/mokly-viewer-selection-canvas.md`,
        which keeps the heading with a pointer, and joined
        `docs/protocol/README.md`.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
- [x] Update the follow-up items that name a changed protocol section, as the
      `plans` skill says.
      Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] 25 items match the changed sections. A fresh check of 2026-12-04
        found 15 problems in 9 of them, and each is fixed. The reports are in
        `.context/element-inspection/m27/reports/`.
        Branch: `calummoore/element-inspection-docs-m27-66bx`.
  - [x] The items of the later answers, and 34 more items that cite a line
        or a rule that those answers or the split changed. A fresh check of
        2026-12-04 of the last two rounds found 12 problems, and a fresh check
        of the two new items and six rewritten items found problems in each.
        Each is fixed. Milestone 25, which another workspace changes, adds
        the definition of the frame's map to "Reads".
        Branch: `calummoore/element-inspection-docs-m27-66bx`.

## Milestone 25: Rust core answers of 2026-12-04

Depends on: none

Apply Cal's answers of 2026-12-04 to the open items of the element map, its
readers, the alignment, and the serializer. One change of the element map
format holds the answers to items 108, 117, and 125 together, before element
maps reach `main`. No release and no commit of `main` holds element maps, so
no stored map needs a migration. This milestone changes the map page, the
references page, and the comparison tree page with its code.

- [x] Apply option C of item 108,
      `plans/follow-ups/tag-checksum-work-bypasses-budget.md`. The tag
      checksum uses one fixed-width digest for each distinct tag. A reader
      then hashes each string of the map's table once, and a fixed number of
      bytes for each row.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Change the writer in `crates/mokly-html/src/element_map.rs`, the Rust
        reader in `crates/mokly-model/src/element_map_validation.rs`, the frame
        check in `packages/frame/src/probe/elements.ts`, and the section
        "Checksum And Digest" of `docs/protocol/mokly-element-map.md`
        together.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Regenerate the checksum values that the Rust tests, the frame tests,
        and the example of `crates/mokly-element-match/README.md` pin.
        Regenerate also the corpus `packages/viewer/tests/fixtures/element-maps/`
        with its three core maps.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Run `npm run build`, and raise the probe budget under decision 4 if
        the probe grows. Regenerate the cloud contract fixtures with
        `cargo xtask mokly-fixtures`. The probe grew from 18,220 to 18,316
        bytes, inside its 18,432-byte budget, so the budget stays.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Design call (2026-12-04), the orchestrator of Milestone 25: the tag
        digest of a tag is the 32-bit FNV-1a hash of its UTF-8 bytes. The tag
        checksum starts at the offset basis, and it extends the hash with the
        four bytes of each row's tag digest, least significant byte first, in
        element-number order. A map without rows keeps 2166136261. Reason: the
        digest uses the hash of the text digest, a reader and the frame then
        hash each distinct tag once and four bytes for each row, and no
        separator byte is needed after a fixed-width value. Cal had not
        answered `plans/follow-ups/frame-tag-checksum-misses-sibling-swaps.md`
        when this TODO started, so the checksum still covers the tag names
        only.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply option D of item 117,
      `plans/follow-ups/region-placement-repeats-region-order.md`. Remove
      `placement` from the region tuple. The alignment counts it from region
      order. Remove the rule `placement` with its corpus cases, and
      `ContractViolation::ElementPlacement`. Change the sections "Format" and
      "Valid Maps" of the map page, and `crates/mokly-model/README.md`. Change
      the step of the section "Alignment" of
      `docs/protocol/mokly-element-references.md` that pairs the regions.
      Regenerate the TypeScript types with `cargo xtask generate-types`.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply option B of item 125,
      [`plans/follow-ups/layers-region-without-elements.md`](https://github.com/mokly-ai/mokly/blob/a203ab735373e43331c9aacf939b8bba4fe956a1/plans/follow-ups/layers-region-without-elements.md). For each region
      that holds no element, the map records its parent element and its
      position among the children of that parent. A region whose own content
      is only nested regions with elements needs no record.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Change the writer, the encoder
        `crates/mokly-model/src/element_map_encoding.rs`, the checks of
        `validate_regions`, the generated `ElementRegion` type, the corpus, and
        the sections "Format" and "Valid Maps".
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Design call (2026-12-04), the orchestrator of Milestone 25: the
        region tuple is `[kind, key, place]`. `place` is null for a region that
        holds an element, itself or in a region inside it. For a region that
        holds no element, `place` is `[parent, position]`. `parent` is the
        nearest element with a number that holds the region, or null when no
        such element holds it. `position` counts the children with a number
        of that element, or of `body`, before the region. So a region in
        `noscript` content gets that `noscript` and 0, and a region in a
        `template` gets the place of the `template`. A new rule `place` of
        valid maps checks that the parent is null or less than `count`, that
        the position is at most the number of children of the parent, and
        that no row names a region with a place as its owner. Reason: the map
        names only elements with a number, so the nearest one stands in for a
        parent without a number, and each region gets one defined place. The
        checks keep a place that cannot place a row out of every reader, as
        decision 9 requires, and each check is linear. A reader cannot check
        that a region without a place holds an element in a nested region,
        because the map holds no region nesting, so only the writer meets
        that rule.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Split `docs/protocol/mokly-element-map.md` for the 250-line cap. Keep
        each heading that another page or a README links, and add the new
        page to `docs/protocol/README.md`.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Milestone 21 places the rows from this record, and it deletes the
        item. Milestone 25 keeps the item and states the record in it for
        Milestone 21, whose own TODO places the rows.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply option D of item 110,
      `plans/follow-ups/region-key-form-and-owner-order-unchecked.md`. Add
      three rules to the section "Valid Maps". Instance and slot keys are
      lowercase 64-hex digests. A row whose parent has an owner region has one
      with the same or a higher index. The `root` region is at index 0.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] The reader checks the key form and the root position for each region,
        with `ContractViolation::ElementRegion` under the corpus rule
        `region`. It checks the owner order for each row from its parent's
        row, with a new variant such as `ElementOwner` under a new corpus rule
        `owner`. The checks stay linear.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Add a corpus case for each broken rule. Two cases break the key form:
        an uppercase key, and a short key such as `card`. One case has a
        `root` region after an `instance` region. One case has a row outside
        its parent's owner region. The matcher tests of
        `crates/mokly-element-match` use 64-hex keys.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply options A and C of item 111,
      `plans/follow-ups/map-readers-disagree-on-json-input.md`. The map gets
      one portable integer rule.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Every integer field and the version accept each equivalent integral
        spelling within one fixed, portable range. Align the Rust checks with
        that rule, and turn on the serde_json feature `float_roundtrip` in
        `crates/mokly-model/Cargo.toml`. State the rule in the section "Valid
        Maps".
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - Design call (2026-12-09), the W-440 orchestrator, after the round 5
    review of the branch: the dependency record of the `dependencies` skill
    for the `serde_json` feature `float_roundtrip`.
    - **Dependency:** `serde_json` 1.0.154, a crate. The change turns on its
      feature `float_roundtrip` in `crates/mokly-model/Cargo.toml`.
    - **Need:** Cal's answer A of item 111 (2026-12-04), and the integer rule
      of the section "File And JSON" of
      `docs/protocol/mokly-element-map-validity.md`: a reader reads each JSON
      number as the nearest binary64 value, as `JSON.parse` does. The default
      parse of `serde_json` reads `9007199254740991.0` as
      9,007,199,254,740,990, and `JSON.parse` reads it as
      9,007,199,254,740,991. The feature gives the `JSON.parse` result.
    - **Candidates:** The raw number text of each integer field, parsed with
      `f64::from_str`, which rounds as `JSON.parse` does. It lost, because it
      adds a raw read to each integer field and replaces the means that Cal's
      answer named. A separate JSON parser for the map reader. It lost,
      because it adds a dependency for the result that `f64::from_str` also
      gives. The feature only in the builds that read maps, through a feature
      of `mokly-model`. It lost, because the reader then gives two results
      for one spelling, by the crates of the build, and the gate builds the
      crates together, so it tests only one result.
    - **Signals:** no new package. The workspace keeps `serde_json` 1.0.154.
    - **Brings:** none. The manifest of `serde_json` says
      `float_roundtrip = []`, so no build gains a package. The cost is in
      time: the manifest gives "an approximately 2x performance cost for
      parsing floats compared to the default best-effort precision".
    - **Artifact needs:** none.
    - **Licence:** no code from another package. `serde_json` stays MIT OR
      Apache-2.0, and the notices do not change.
    - **Consumers inherit:** the feature. Cargo builds one copy of
      `serde_json` for each build, with the union of the features that its
      dependents ask for. So each build with `mokly-model` gets the feature:
      13 Mokly crates, `xtask`, and each build of the whole workspace. In the
      cloud, `mkc-api` gets it through `mokly-link` since #750
      (`crates/mkc-api/Cargo.toml:75`), and `mkc-catalogue-server` gets it
      too. Both cloud Dockerfiles build the two crates in one `cargo build`
      (`infra/docker/mkc-api.Dockerfile:11`,
      `infra/docker/mkc-catalogue-server.Dockerfile:25`), and the catalogue
      server tests take `mkc-api` as a dev-dependency. The cloud tests of the
      gate, `cargo nextest run -p "mkc-*"`, get it too. Each JSON float that
      these builds parse then rounds as `JSON.parse` does, at the higher
      cost. #750 met the same path for `preserve_order`, which changed the
      key order of the regenerated OpenAPI document. One result then depends
      on the build command. The cloud helpers at
      `crates/mkc-mokly-contract/src/json_integer.rs:51-52` and
      `crates/mkc-mokly-contract/src/json.rs:69-70` read
      `9007199254740991.0` as 9,007,199,254,740,991 in the deployed `mkc-api`
      and `mkc-catalogue-server` builds and in the cloud tests of the gate.
      A run of that crate alone, such as `cargo test -p mkc-mokly-contract`,
      builds `serde_json` without the feature, so the helpers read
      9,007,199,254,740,990. No test pins such a spelling today, so a later
      test of one passes or fails by the command.
  - [x] Add the decimal version case to the shared corpus. Change the decimal
        case of the test
        `all_versioned_boundaries_reject_versions_before_payloads` for the map
        reader.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Decide the result for repeated object keys, lone surrogates, a
        leading byte order mark, and invalid UTF-8 inside a string. Record the
        result of each reader in the corpus, with a new field for the raw
        bytes of a case of invalid UTF-8. Change the paragraph "The corpus
        leaves out" of `packages/viewer/tests/fixtures/element-maps/README.md`.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Design call (2026-12-04), the orchestrator of Milestone 25: each of
        the four inputs keeps the result that the Rust reader gave before. A
        field that the format names and that occurs twice, also when one
        spelling of its key uses an escape, makes the map invalid under the
        rule `shape`, and a repeated `schemaVersion` does so before the
        version gate. A repeated field that the format does not name is
        ignored. A lone surrogate in a string that the format names, in a
        region kind or key, or in a key of the map object gives `shape`. A
        lone surrogate in a value that the format does not name is ignored. A
        leading byte order mark and invalid UTF-8 give `shape`. Reason: the
        viewer can give each of these results, because it can decode the
        response bytes as UTF-8 with the fatal flag and keep a byte order
        mark, scan the keys of the map object for repeats, and check each
        named string with `String.prototype.isWellFormed`. So nothing changed
        what the Rust reader accepts or rejects. `response.json()` cannot give
        these results, because it drops a byte order mark and replaces
        invalid UTF-8, and `JSON.parse` keeps the last of two repeated keys.
        The rules are in the section
        [File And JSON](../docs/protocol/mokly-element-map-validity.md#file-and-json)
        of the validity page.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply option E of item 109,
      `plans/follow-ups/map-decoding-can-exhaust-host-memory.md`. One lookup,
      two map reads and one `align` call, gets one memory budget in bytes.
      Every platform counts the budget the same.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] The reads and the tables of the alignment charge the budget before
        each allocation, through a structural charge such as one budgeted
        constructor. A lookup past the budget gives a typed limit result.
        `Work::new` in `crates/mokly-element-match/src/work.rs` and the test of
        its default budget cover the memory limit too.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Measure the memory of the largest pair that a host must accept, such
        as two maps of 1,000,000 rows with one edit. Set the budget from that
        measurement, and save the measurement under
        `.context/element-inspection/`.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] State the budget and its limit result in
        `docs/protocol/mokly-element-references.md`, section "Work Budget".
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Design call (2026-12-04), the orchestrator of Milestone 25: the
        reader charges its decode through serde seeds with a scratch
        reservation made before each parse phase, not through a counting
        pass before the decode. The budget is the largest counted lookup of
        the pairs that a host must accept, rounded up to the next 128 MiB,
        with 1 GiB as the floor: 1,073,741,824 bytes. The region indexes of
        the alignment take one coarse reservation for each region. The host
        passes one `LookupBudget` to both reads, and `align` consumes it; a
        map read on another budget gives `AlignError::BudgetMismatch`. A read
        past the budget gives `ReadError::TooLarge`, and `align` gives
        `AlignError::TooLarge` for either budget. Reason: the seeds keep one
        parser and its rules of items 110 and 111, a counting pass would
        repeat them; the measured pairs fit the budget, and both hostile
        shapes of item 109 are refused; one consumed budget keeps a host
        from splitting a lookup over several budgets. The measurement is in
        `.context/element-inspection/memory-measurement-2026-12-04.md`.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply option B of item 112,
      `plans/follow-ups/nested-noscript-replacement-drops-tag-name.md`. Keep a
      nested `noscript` with its name and its attributes. Close it with a
      wrapper whose end tag closes it: an HTML `applet`, an SVG `g`, or a
      MathML `mrow`.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Change `Tag::nested` in `crates/mokly-html/src/noscript_tags.rs` and
        the serializer. Update the paragraph on nested `noscript` end tags of
        `docs/protocol/mokly-comparison-tree.md`, and the serializer paragraph
        of `crates/mokly-html/README.md`.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Design call (2026-12-04), the orchestrator of Milestone 25: the
        normalization reparse marks each wrapper that the serializer adds,
        and its parent check compares the children of a marked wrapper with
        the wrapper's own parent. The wrapper stays in the normalized tree,
        and its private mark reaches no served byte. Reason: without it, a
        generated wrapper gives a false `html-foster-parented` warning,
        which fails `build --strict`, and option B adds no warning. An
        authored element that the parser moves still gives the warning.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
  - [x] Update the tests of
        `crates/mokly-html/src/_tests_/noscript_nested_tests.rs`. Add a parse
        round trip that writes each authored tree, parses the bytes again, and
        compares the trees.
        Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply option A of item 116,
      `plans/follow-ups/reference-without-later-map.md`. In
      `docs/protocol/mokly-element-references.md`, section "Following A
      Reference", state when a host cannot follow a reference. It cannot when
      the later build has no view for its scope, or has the view but no map.
      The host then shows the state of a missing or a broken earlier map.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Apply Cal's answers of 2026-12-04 to items 137 and 139 in the section
      "Reads" of `docs/protocol/mokly-element-map.md`: option E of item 137
      with the path of its option A,
      `plans/follow-ups/control-preview-map-has-no-address.md`, and option C
      of item 139,
      `plans/follow-ups/host-hover-names-no-element-outside-inspect.md`.
      "Reads" gives one definition of the frame's map, which every rule uses:
      the map of the document key for a saved view, and the map at one fixed
      path under the render id for a control preview of Serve. While a host
      listens to hover or click, the viewer reads the map and runs the runtime
      check of each frame that shows, in every tab. The status line of the
      page names both reads and links Milestone 7, which builds them. The
      section keeps its heading and its anchor. The section "Checksum And
      Digest" moved to `docs/protocol/mokly-element-map-checksum.md` for the
      250-line cap. The section "Design calls of Milestone 27" records the
      call that this milestone writes both rules.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Keep each changed protocol page under the 250-line cap.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Delete each follow-up item that this milestone fixes: those of items
      108, 109, 110, 111, 112, 116, and 117. Fix the links to them in
      `plans/`, `docs/`, and every `README.md`, and keep the **Related** lines
      of the other items true.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.
- [x] Update the follow-up items that name a changed protocol section or one
      of these answers, as the `plans` skill says. Examples are
      `plans/follow-ups/frame-tag-checksum-misses-sibling-swaps.md`,
      `plans/follow-ups/contract-violation-table-test.md`, and
      `plans/follow-ups/cloud-element-comments-alignment-step.md`.
      Branch: `calummoore/element-inspection-core-answers-m25-g9kh`.

## Milestone 28: Path rules of authored files

Depends on: none

Apply Cal's answers of 2026-12-04 to three items on the repository path of an
authored file. They are older problems. The shared path predicate
`is_repository_path` of `crates/mokly-model/src/paths.rs` exists only on this
branch, so their fix lands here.

- [x] Apply option A of item 114,
      [`plans/follow-ups/colon-source-paths-break-the-index.md`](https://github.com/mokly-ai/mokly/blob/43b972adb579d612c5058ba98ecc127ab1d45d44/plans/follow-ups/colon-source-paths-break-the-index.md),
      which commit `f80fa60bb` of this milestone deleted on 2026-12-04. At
      discovery, check the repository path of each authored file with
      `is_repository_path`. Fail the build with a diagnostic that names the
      file.
      Branch: `calummoore/element-inspection-path-rules-m28-l0ie` and
      `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] State the failure, with its code and its exact text, in
        `docs/protocol/mokly-paths.md`, section "Diagnostics". No reader
        changes. No published path then breaks the path rule: not in the
        index, the element maps, or the usage records. This step and its
        parent wait for Milestone 31, which builds Cal's answer A of
        2026-12-05 to item 135,
        [`plans/follow-ups/defining-module-paths-break-the-index.md`](https://github.com/mokly-ai/mokly/blob/07896502787ef2177a709c6e1e3a351471f9810a/plans/follow-ups/defining-module-paths-break-the-index.md),
        which Milestone 31 deleted on 2026-12-05. A
        defining module that no root matches can still give an entry
        `sourcePath` that breaks the rule until then.
        Milestone 31 built the check of the defining modules, and the
        section "Diagnostics" states both checks.
        Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] Add a build test with a file whose path holds a colon, where the
        platform allows such a name.
        Branch: `calummoore/element-inspection-path-rules-m28-l0ie`.
- [x] Apply option A of item 120,
      `plans/follow-ups/backslash-file-names-get-wrong-paths.md`, with option A
      of item 114. `relative` in `crates/mokly-catalogue/src/config.rs` joins
      the components of the relative path with `/`. A Linux or macOS file name
      then keeps its backslash. The check of item 114 then fails such a file
      at discovery, with a diagnostic that names the real file. Add a test that
      runs only where a file name can hold a backslash.
      Branch: `calummoore/element-inspection-path-rules-m28-l0ie`.
- [x] Apply option B of item 119,
      `plans/follow-ups/index-source-path-accepts-nul.md`. The entry check of
      the strict index reader uses `is_repository_path`. That check is the
      `sourcePath` check of `metadata` in
      `crates/mokly-model/src/public_validation.rs`.
      Branch: `calummoore/element-inspection-path-rules-m28-l0ie`.
  - [x] `readers::index` then rejects a NUL with
        `ContractViolation::SourcePath`, and `readers::index_lenient` keeps its
        `PublicPath` result. Add a NUL `sourcePath` case for both readers.
        Branch: `calummoore/element-inspection-path-rules-m28-l0ie`.
  - [x] Extend the entry of `src/paths.rs` in `crates/mokly-model/README.md` to
        entry source paths.
        Branch: `calummoore/element-inspection-path-rules-m28-l0ie`.
- [x] Delete the three items, and fix the links to them. Keep the **Related**
      lines of the other items true, such as those of
      `plans/follow-ups/repository-path-rule-copies-differ.md` and
      `plans/follow-ups/builds-write-source-paths-readers-reject.md`.
      Branch: `calummoore/element-inspection-path-rules-m28-l0ie`.

## Milestone 29: Windows base names under the path rule

Depends on: 28

On Windows, the discovery check of Milestone 28 misses some names of a base
commit. The walk turns a `\` in a Git name into a separator, so the lookup
misses the file, and a directory with such a name is skipped as vanished. A Git
name with a drive prefix fails the whole base with `config-invalid`. Round 1 of
the review of pull request #712 found it, with the final call
`fix now, apply C, and fix after merge, apply B`. On 2026-12-04 the W-440
orchestrator chose that this milestone builds option C, and that pull request
#712 does not wait for it. Reason: the fix changes a shared trait in 15
implementers outside Milestone 28, so it gets its own branch. It still lands
before this plan's branch merges into `main`, as the fix rule says for a High
finding. [`windows-base-names-skip-the-path-rule.md`](https://github.com/mokly-ai/mokly/blob/06443c5be/plans/follow-ups/windows-base-names-skip-the-path-rule.md),
which #720 deleted on 2026-12-04, held the evidence and the options.

The Linux suites of CI run on Linux. The CI job "Native" also runs the Rust
tests of the native test scope on `windows-2025` and `macos-26` runners. The
last run of pull request #712 had eight Windows shards and five macOS shards.
The rule of the native test scope is in `xtask/src/check/native_scope.rs`, and
its lists are in `xtask/src/check/native_scope/neutral.rs` and
`xtask/src/check/native_scope/stress.rs`.

- [x] Before the code changes, settle the open question of option C: may the
      new `SourceTree` method be required? A required method makes each
      implementer without it fail to compile. Option C of
      `plans/follow-ups/projection-hint-forwarding-untested.md` and option B of
      `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md` call that
      effect a new build error that only the user can approve. When that
      reading holds, ask Cal. Else, or when Cal does not approve it, give the
      method a default body that returns an empty list, with a test that each
      wrapper forwards it.
      Settled on 2026-12-04 by the W-440 orchestrator: the method is
      required. The section "Design calls of Milestone 29" gives the reason.
      Those two items and
      [`plans/follow-ups/stream-forwarders-untested.md`](https://github.com/mokly-ai/mokly/blob/49416ef4873c5648458dbefff2734fd3fad049a7/plans/follow-ups/stream-forwarders-untested.md)
      no longer call such a method a new build error.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] Build option C: a `SourceTree` method in
      `crates/mokly-source-interface/src/tree.rs` that lists the repository
      paths below a directory that the host cannot hold as native paths, so
      that discovery checks them in their Git spelling. On Windows, these are
      the names with a `\` or a drive prefix.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
  - [x] `GitTree` in `crates/mokly-compare/src/git_tree.rs` answers from its
        index, and `WorkingTree` in
        `crates/mokly-catalogue/src/working_tree.rs` returns an empty list.
        Branch: `calummoore/element-inspection-windows-base-names-kku0`.
  - [x] `FixtureTree` in `crates/mokly-catalogue/tests/support/memory.rs`
        returns the fixture paths that a test marks as names that the host
        cannot hold, and leaves them out of `children`, so that the discovery
        part runs on every platform. The other five test trees return an empty
        list.
        Branch: `calummoore/element-inspection-windows-base-names-kku0`.
  - [x] Each of the seven wrappers forwards the call: `SourceSnapshot` in
        `crates/mokly-graph/src/source_snapshot.rs`, `SideTree` in
        `crates/mokly-render/src/sources.rs`, `LeasedTree` in
        `crates/mokly-render/src/source_lease.rs`, `RecordingTree` in
        `crates/mokly-render/src/stylesheet_capture.rs`, `CapturedTree` in
        `crates/mokly-static/src/fingerprint.rs`, `CancellableTree` in
        `crates/mokly-cli/src/cancelled_work.rs`, and `InjectedTree` in
        `crates/mokly-cli/src/test_faults/mod.rs`. `SideTree` and `LeasedTree`
        each hold two inner trees, so choose which of them answers.
        Branch: `calummoore/element-inspection-windows-base-names-kku0`.
  - [x] Discovery applies the root rules to each listed path in its Git
        spelling, counts the matched paths for the empty-root check, and adds
        their issues in the same UTF-16 order. It covers directories too. One
        builder makes the `invalid-source-path` issue of a walked path and of a
        listed path.
        Branch: `calummoore/element-inspection-windows-base-names-kku0`.
  - [x] When the root globs match a listed path, keep a `\` as a character of
        a name. On Windows, both public constructors of a globset path change
        each `\` to `/`, and no public API stops that, so `*.screen.html`
        matches `report\2026.screen.html` on Linux but not on Windows. Choose
        the way, for example a match of each part of the Git name on its own.
        Branch: `calummoore/element-inspection-windows-base-names-kku0`.
  - [x] Add a clause for the new method to each strict `Unimock::new` test of
        `SourceTreeMock` that runs discovery. 23 test files mock
        `SourceTreeMock::children` today.
        Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] Add a memory tree test that runs on every platform: a fixture under
      `crates/mokly-catalogue/tests/fixtures/identity/`, run from
      `crates/mokly-catalogue/tests/identity_3_tests.rs`. Its input: a fixture
      that marks `specs/report\2026.screen.html`, `specs/a\b/home.screen.html`,
      and `specs/c:2026.screen.html` as names that the host cannot hold, beside
      `specs/home.screen.html`. Its expected result: one build failure with
      three `invalid-source-path` issues, for `specs/a\b/home.screen.html`,
      `specs/c:2026.screen.html`, and `specs/report\2026.screen.html` in that
      UTF-16 order, each with the text of the section "Diagnostics" of
      `docs/protocol/mokly-paths.md`.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] Add a `#[cfg(windows)]` test in `crates/mokly-cli/tests/`, beside
      `base_validation_failure_keeps_the_head_catalogue_and_prints_each_source_diagnostic`
      of `changes_build_tests.rs`, or in a new file when that file would pass
      300 lines. Its input: a Git fixture whose base commit holds
      `specs/report\2026.screen.html`, `specs/a\b/home.screen.html`, and
      `specs/c:2026.screen.html`, which may need `git mktree`, and a working
      tree without them. Its expected result: `build` exits 0 and prints
      `Changes unavailable · base validation failed`, and its base lines name
      the three paths with `invalid-source-path`. The CI job "Native" on
      `windows-2025` runs it, because a Linux machine cannot. Check that the
      lists of the native test scope do not leave it out.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] C makes the sentence of `docs/protocol/mokly-paths.md:183-184`, "On
      Linux and macOS, a backslash or a colon in a name breaks the rule.",
      incomplete for a base commit on Windows. State the changed rule in the
      section "Diagnostics" of that page.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] When that sentence changes, update each follow-up item that cites the
      section "Diagnostics" of `docs/protocol/mokly-paths.md`. Today these are
      `plans/follow-ups/backslash-conversions-split-file-names.md`,
      `plans/follow-ups/catalogue-diagnostics-print-location-twice.md`, and
      `plans/follow-ups/defining-module-paths-break-the-index.md`.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] Describe the new method in `crates/mokly-source-interface/README.md`,
      which describes each `SourceTree` operation.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] Remove the status lines that link this milestone from
      `docs/protocol/mokly-paths.md` and `docs/protocol/mokly-git.md`. In the
      status line of `docs/protocol/mokly-root-discovery.md`, remove the
      Windows part and its link to this milestone, and keep each other part.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.
- [x] Delete `plans/follow-ups/windows-base-names-skip-the-path-rule.md`, fix
      the links to it, and record its wider fix B as a new follow-up item for
      after the merge.
      `plans/follow-ups/windows-base-names-bypass-the-walk.md` records B.
      Branch: `calummoore/element-inspection-windows-base-names-kku0`.

## Milestone 31: Answers of 2026-12-05

Depends on: 20, 28

Apply Cal's answers of 2026-12-05 to items 135 and 149.

- [x] Apply option A of item 135,
      [`plans/follow-ups/defining-module-paths-break-the-index.md`](https://github.com/mokly-ai/mokly/blob/07896502787ef2177a709c6e1e3a351471f9810a/plans/follow-ups/defining-module-paths-break-the-index.md),
      which this milestone deleted on 2026-12-05. At
      catalogue preparation, check the source path of each definition with
      `is_repository_path`, where the build already checks the sources that
      the sidecar describes, in `crates/mokly-catalogue/src/prepare_definitions.rs`.
      Fail the build with `invalid-source-path` and the text of the discovery
      check, with one issue for each such defining module, built by the one
      builder of that issue. Cal approved this new build error.
      Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] Extend the section "Diagnostics" of `docs/protocol/mokly-paths.md`.
        Then tick the open step of Milestone 28 that waits for this answer.
        Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] Add a build test in which an entry module re-exports a definition of
        a module whose path holds a colon, where the platform allows such a
        name. The build fails with one issue that names the defining module.
        A preparation test with mocks also covers the issue order on every
        platform.
        Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] Delete the item, and fix the links to it. Its wider fix E is the new
        item `plans/follow-ups/published-source-paths-have-no-validated-type.md`.
        Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
- [x] Apply option C of item 149,
      [`plans/follow-ups/same-origin-inspect-on-retired-document.md`](https://github.com/mokly-ai/mokly/blob/07896502787ef2177a709c6e1e3a351471f9810a/plans/follow-ups/same-origin-inspect-on-retired-document.md),
      which this milestone deleted on 2026-12-05. The
      same-origin mount ends when a completed load leaves its assigned
      resource, as `postMessageAdapter` already does. A host then needs a
      fresh mount after the reader goes back. Cal chose this over the tested
      later-load step on `main`.
      Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] Change `packages/frame/src/adapters/same_origin_mount.ts` and its
        adapter. Change the later-load case of
        `tests/same_origin_mount_timer.test.ts` to the new rule, and add a
        test in which `inspect(true)` on a retired document rejects with
        `disposed`. The adapter needed no change.
        Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] State the rule in `docs/protocol/mokly-frame-adapter.md` and
        `docs/protocol/mokly-frame-adapter-same-origin.md`, and state the
        recovery for a host. Check that the viewer starts a fresh mount when
        a frame's mount ends this way, and change the viewer only where it
        does not. The rule and the recovery are in the new page
        `docs/protocol/mokly-frame-mount-lifecycle.md`, which the adapter
        page links, because the adapter page had no room under its cap. The
        viewer started no fresh mount, so its mount hook now mounts a frame
        again when a later load ended its built-in mount and shows its
        assigned resource again. The browser spec
        `tests/browser/browse_navigation_return.spec.ts` covers it.
        Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.
  - [x] Delete the item, and fix the links to it. Its wider fix D is the new
        item `plans/follow-ups/ended-mounts-send-the-host-no-event.md`.
        Branch: `calummoore/element-inspection-answers-of-2026-12-05-qgcr`.

Evidence: `.context/element-inspection/m31/` holds the briefs under
`prompts/`, the reports `rust-report.md`, `frame-report.md`,
`docs-report.md`, and `docs-report-phase-2.md`, the logs of the
implementors, and the orchestrator's checks in the files that start with
`orchestrator-`.

## Milestone 32: The Layers mark check

Depends on: 26, 30

Apply Cal's answer B of 2026-12-06 to item 146: one check of the Layers mark
rule over every Inspect copy of the design mockups. Cal approved this test for
the class.

- [x] Apply option B of item 146,
      [`plans/follow-ups/design-catalogue-rule-checks.md`](https://github.com/mokly-ai/mokly/blob/b28ac206832343ee7653a95305dadc935c80862b/plans/follow-ups/design-catalogue-rule-checks.md),
      which this milestone deleted on 2026-12-07. In every Inspect copy
      of the design catalogue that draws the Layers tree and the Selection
      section, the tree marks exactly one row when the section shows a
      selected instance or element. It marks no row when the section shows the
      hint or a selected frame of a variant set. Cal did not take options C
      and D, so no check covers the phone sheet rules over every artboard.
      Branch: `calummoore/element-inspection-layers-mark-check-m32-ie6u`.
  - [x] Add the check to the design catalogue tests, in a helper under
        `tests/helpers/` or in a new test file, because
        `tests/design_catalogue.test.ts` has 296 lines of its 300-line cap.
        The check reads every Inspect copy of every design document that the
        build writes. It fails when it finds no copy of a kind that the rule
        names, so that a changed markup cannot make it pass on no copy. The
        check is `layersMarkViolations` in the new
        `tests/helpers/design_layers_marks.ts`, which the existing test "a
        selection opens and marks its own row in the Layers tree, whatever its
        kind" runs, and the test file has 299 lines. It reads 284 Inspect
        copies, with copies of each of the four kinds, and every copy follows
        the rule.
        Branch: `calummoore/element-inspection-layers-mark-check-m32-ie6u`.
  - [x] Show that the check can fail: remove the mark from one copy in a
        scratch build, and see the check fail with the name of that copy.
        With the mark removed in `design/canvas/layers/element`, the check
        failed and named the selection copy of the two desktop documents of
        that state, which alone draw it.
        Branch: `calummoore/element-inspection-layers-mark-check-m32-ie6u`.
  - [x] Delete the item, and fix the links to it. Each item whose
        **Related** line says what option C of the item would check says
        that Cal chose B on 2026-12-06. Each of the 11 items that linked the
        item now links it at commit `b28ac2068`, and each entry that named
        option C says that Cal chose B on 2026-12-06.
        Branch: `calummoore/element-inspection-layers-mark-check-m32-ie6u`.

Evidence: `.context/element-inspection/m32/` holds the briefs under
`prompts/`, the reports `non-ui-report.md` and `docs-report.md`, the counts
`non-ui-counts.md`, the timing `non-ui-timing.md`, the failure proofs under
`proofs/`, the ledger `ledger.md`, and the orchestrator's checks in
`orchestrator-static-count.txt` and under `logs/`.

## Milestone 33: Answers of 2026-12-08

Depends on: 7, 18

Apply Cal's answers of 2026-12-08 to items 184 (B), 185 (B), and 186 (C).
Every host pick ends when another owner takes the inspection claim, an element
pick starts again after a ready usage update, and `CanvasView` names who
placed a view in one field. Cal approved the change of the instance pick on
`main` and the removal of the released `fitted`.

- [x] Apply option B of item 184, `plans/follow-ups/pick-end-at-another-claim.md`.
      Every host pick, of an instance or of an element, ends once with
      `onPickEnd({ reason: "cancelled" })` when another owner takes the
      inspection claim, such as `highlightInstances`, `highlightElements`, or
      Highlight components. So the instance pick also ends at a host
      highlight. The evidence restore of a pick updates the watched claim and
      does not end the pick.
      Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Change the host bridge under `packages/viewer/src/viewer` and the
        inspection controller in
        `packages/viewer/src/shell/frame_inspection_controller.ts`. Today only
        the element pick watches its claim, in
        `packages/viewer/src/viewer/host_bridge_element_pick.ts`.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Add viewer tests. An instance pick ends once with `cancelled` at
        `highlightInstances`. An element pick ends once with `cancelled` at
        `highlightInstances`. An instance pick ends once with `cancelled` at
        `highlightElements`. An evidence restore keeps an active pick, with no
        `onPickEnd`.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Check the `highlight` cases of
        `tests/browser/viewer_inspection_ownership.spec.ts`. They call
        `highlightInstance` during an active instance pick and expect a later
        end of that pick. Under B, the highlight ends the pick with
        `cancelled` first, so change the expected events to B.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Check `plans/follow-ups/instance-pick-end-leaves-highlight-mode.md`
        and `plans/follow-ups/failed-restore-ends-pick-without-event.md`.
        Delete each item whose case B removes, or narrow it to the case that
        stays.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
- [x] Apply option B of item 185,
      `plans/follow-ups/element-pick-ends-at-ready-usage-update.md`. After a
      usage update of a frame of an active element pick, the viewer waits for
      the new runtime check of that frame. When the new usage is ready and
      valid and the check passes, it starts the element pick of the frame
      again with `pickElements(true)`. It ends the pick once with `evidence`
      only when the new usage is not ready or valid, or when the new check
      fails. A click between the update and the restart picks nothing, as for
      the instance pick. The frame rule of
      `docs/protocol/mokly-frame-elements.md`, that a usage update ends the
      frame's element pick without an event, does not change.
      Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Change `packages/viewer/src/viewer/host_bridge_evidence.ts`, whose
        evidence callback ends an element pick with `evidence` at each usage
        update of its frames today, and the element pick in
        `packages/viewer/src/viewer/host_bridge_element_pick.ts`. End the pick
        in the run of the update when the new usage is not ready or valid. If
        the end waits, check the clause that
        `plans/follow-ups/element-pick-conditions-change-nothing.md` calls dead
        again, and update that item.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Add viewer tests. A ready update keeps the pick and sends
        `pickElements(true)` again after the new check passes. An update whose
        new usage is not ready ends the pick once with `evidence`. An update
        whose new check fails ends the pick once with `evidence`.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Add a case for the element pick to
        `tests/browser/viewer_evidence.spec.ts`, beside the instance pick case
        "same-origin ready evidence restores active pick on retained frames".
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Write the case of a ready update during an element pick that
        `plans/follow-ups/element-features-lack-usage-update-tests.md` waited
        for, and update that item. Name in that item the files and the titles
        of the tests of this TODO, so that its option D can check its own
        cases against them.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
- [x] Apply option C of item 186,
      `plans/follow-ups/canvas-view-placer-two-fields.md`. `CanvasView` of
      `@mokly/ui` replaces `fitted` and the optional `movedBy` with one
      required field `placedBy: "fit" | "reader" | "host"`. Cal approved the
      break of each host that reads or writes `fitted`.
      Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Change `packages/ui/src/canvas-stage/canvas-view.ts`,
        `packages/ui/src/canvas-stage/use-canvas-view.ts`, and every consumer,
        such as `packages/viewer/src/shell/use_sheet_pan.ts`. Change the
        package tests, such as `packages/ui/tests/canvas-view.test.ts`,
        `canvas-stage.test.tsx`, `canvas-stage-kept.test.tsx`, and
        `canvas-point-zoom.test.tsx`, and the viewer tests.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] With the `external docs implementor`, add a section to the shipped
        guide `docs/guides/start/upgrade.md`. It lists the removed `fitted` of
        `CanvasView` and its replacement `placedBy`. It also says that a host
        highlight now ends an active instance pick with `cancelled`.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
  - [x] Delete the item, and fix the links to it.
        Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
- [x] With the `external docs implementor`, update the external host docs that
      state the ends of a pick and the element pick, such as
      `packages/viewer/docs/api/README.md`.
      Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.
- [x] Remove or narrow each status line that links this milestone, in
      `docs/protocol/mokly-viewer-selection.md`,
      `docs/protocol/mokly-viewer-element-host-features.md`,
      `docs/protocol/mokly-viewer-markers.md`,
      `docs/protocol/mokly-frame-usage.md`, and `packages/ui/README.md`.
      Branch: `calummoore/element-inspection-answers-of-2026-12-08-pzhv`.

Evidence: `.context/element-inspection/m33/` holds the ledger `ledger.md`, the
briefs under `prompts/`, the reports of the implementors and of the items
check under `reports/`, and the logs, the 10-run counts, and the failure
proofs under `logs/`.

Review round 1 of 2026-12-08, of pull request #787 at `fb2744c98`: eight Low
findings. Fixed: four tests of the restart rules, the plan's claim about the
other pick ends, and five item and pointer corrections. Deferred to follow-up
items: the click of an instance pick while it restores,
`plans/follow-ups/instance-pick-takes-clicks-while-restoring.md`, which a
status line of `docs/protocol/mokly-viewer-element-host-features.md` links,
and the three end paths at another owner,
`plans/follow-ups/pick-end-at-another-owner-has-three-paths.md`. Review round
2 of 2026-12-09, at `35784797c`, found five Low findings: four fixed, the tests
of the restart's later checks, the status lines of three items, the revision of
the Node harness's builder, and two item facts, and one, the claim watch's id
check, removed by its check; the branch merged Milestone 8 at `c618e9335` in
the same round. The findings file is in the review folder of the branch under
`.context/reviews/`.

## Milestone 12: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Check the latest Mokly release with `gh release list`. Check that no
      release has shipped frame wire version 6, and that no other change
      took a new frame wire number on `main` in this release window. When
      one did, the frame message changes of this branch wait for the next
      release window, under the rule of
      `docs/protocol/mokly-format-versions.md`. Milestone 6 already moved
      the element messages to version 6. Cal decided on 2026-12-08 that this
      branch merges into `main` before the live presence branch
      `calummoore/live-presence-cursors-implementation-degj`, which defines a
      version 6 of its own with a `canvas-pointer` event. That branch then
      adds its event on top of this branch's version 6, or of version 7 when a
      release ships between the two merges.
      Checked 2026-12-09: the latest release, v0.26.0, ships frame wire
      version 5, as `main` does. The release pull request #747 for 0.27.0 is
      open.
      Checked again 2026-12-09 at 13:10 UTC: `main` released 0.27.0 at
      11:09 UTC with frame wire version 5, and `main` is at version 5. No
      release has shipped version 6, so the version 6 of this branch goes into
      the next release.
      Branch: `calummoore/json-data-views-mm0d`.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
      CI run 48315932781 on `fff71709c` passed the complete gate, 59 of 59
      jobs.
      Branch: `calummoore/json-data-views-mm0d`.
- [x] Commit with Conventional Commits and push the branch.
      Branch: `calummoore/json-data-views-mm0d`.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
      Rounds 5 and 6 of the review ran in two waves, each with two fix
      rounds. The findings file is
      `.context/reviews/calummoore/json-data-views-mm0d/findings.md`.
      Branch: `calummoore/json-data-views-mm0d`.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds. Cal's answer of
      2026-12-09, "merge when ready" and "when no blocking decisions
      remain", lets the orchestrator merge the pull request into `main` when
      it is ready and no item about the change waits for Cal, as the
      `finish-work` skill says.

      The squash commit marks the break with `!` in its title and holds a
      `BREAKING CHANGE:` footer, as `docs/protocol/npm-release-management.md`
      says. Release Please reads at most about the first 64 KiB of a commit
      message through the GitHub API, and its note runs from the first
      `BREAKING CHANGE:` marker to the first blank line. So the squash
      message has this form, with the footer block as the first paragraph
      directly after the title, and the rest of the body after one blank
      line, such as the default list of commit messages:

      ```text
      feat!: {title}

      {footer block}

      {rest of the body}
      ```

      The title is a Conventional Commits title of at most 72 characters.
      The footer block is the block below, copied as it is: its marker line
      holds the lead sentence, each break follows on its own `- ` line, each
      wrapped line has two spaces of indent, and the block has no blank line
      and no angle brackets.

      ```text
      BREAKING CHANGE: element inspection changes the published packages:
      - The frame probe accepts only wire version 6, so an adapter of version
        5 or earlier, such as the one of an earlier desktop app or of an
        earlier `@mokly/viewer`, cannot mount pages of this release.
        `postMessageAdapter` still opens version 5 and 4 pages.
      - Version 6 sends a `boundaries` list that passes the message cap in
        parts with `more: true`, and a custom adapter joins them.
      - The `click` event of `FrameEvent` has `key: string | null`.
      - A `sameOriginAdapter` mount ends at a later load of a document that
        it does not accept, and later calls reject with `disposed`.
      - `CanvasView` of `@mokly/ui/canvas-stage` has `placedBy` in place of
        `fitted`.
      - `PanelTab` of `@mokly/ui/panel-tabs` adds `"browse"`.
      - The subpath `@mokly/ui/instance-tree` is removed, with
        `InstanceTree`, `InstanceNode`, `InstanceViewport`, and
        `InstanceTreeUsage`.
      - Another inspection owner, such as a host highlight or Highlight
        components, ends an active pick of either target once with
        `cancelled`, and a pending `startPick` rejects with `disposed`.
      - `PickEnd` adds the member `reason: "selected"` with `element`.
      - `ViewerMarker` is a union of an instance marker and an element
        marker.
      - In the Browse tab, which a mount opens, a host instance highlight
        only draws: hover and click report any instance, and the page's
        links follow.
      - The build of `@mokly/mokly` fails with `invalid-source-path` for each
        file that a root matches whose repository path holds a backslash or
        a colon, also a file that a folder record excludes, and for each
        module with such a path that calls a definition function such as
        `defineScreen`, also outside the roots. A base commit with such a
        file shows Changes as unavailable.
      - `build` and Serve write an element map for each current screen and
        component view at `mokly-viewer/elements/{documentKey}.json`. A host
        on another origin than its viewer sends the CORS headers of
        `mokly-viewer/entries/**` on these files too.
      - On Linux and macOS, a backslash in the path of the configuration
        file from the Git root no longer becomes a slash, so
        `mokly publish` fails with `export-invalid` after the render.
      - Each element map counts toward the upload limit of 60,000 files, so
        `mokly publish` of a catalogue near the limit can fail with
        `upload-too-large`.
      ```

      Before the merge, save the real squash message to a file and check the
      note that Release Please takes from it. The command prints one note,
      whose text holds the lead sentence and every break as a nested list:

      ```bash
      node -e 'const { parseConventionalCommits: parse } = require("./node_modules/release-please/build/src/commit.js"); const message = require("node:fs").readFileSync(process.argv[1], "utf8"); for (const commit of parse([{ sha: "x", message, files: [] }])) console.log(commit.type, commit.breaking, JSON.stringify(commit.notes));' {message file}
      ```

Evidence for the v10 merge is in `.context/element-inspection/merge-main-2026-12-02b.md`.
Evidence for the comparison copies and 0.25.0 merge is in
`.context/element-inspection/merge-main-2026-12-02c.md`.
Evidence for the 0.25.1, sidecar, and cloud build takeover merge is in
`.context/element-inspection/merge-main-2026-12-03.md`.
Evidence for the cloud frame probe merge is in
`.context/element-inspection/merge-main-2026-12-03b.md`.

## Post-merge follow-up (non-blocking)

- [x] After the next release, publish a catalogue to a preview environment
      with the released CLI, and smoke-test element selection in the Mokly
      Cloud viewer.
      Recorded on 2026-12-09 as a follow-up item, because the plan goes
      before the merge: `plans/follow-ups/element-selection-released-cli-smoke.md`.
- [x] Record the web fonts of private comparison documents, which load
      without the catalogue cookie, as a follow-up item.
      Done on 2026-12-09 in the fix round of review round 5:
      `plans/follow-ups/private-comparison-fonts-load-without-cookie.md`.
