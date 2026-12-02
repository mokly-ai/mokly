# Element inspection

Status: Active. On branch `calummoore/json-data-views-mm0d`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. Cal answered decisions 1 to 9 by 2026-12-02, and on 2026-12-02 also review items 46 (E) and 3 (B) of the core maps branch and finding 81 (D) of the Milestone 5 review. Decision 8 chose a new option I, a split between a Browse mode and an Inspect mode. The questions that option I leaves open are decisions 13 and later, which wait for Cal.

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
  selection on the canvas, the element events, the element pick, element
  markers, element highlight, and scroll to an element.
- A new page, `docs/protocol/mokly-element-references.md`: the element
  reference, the alignment of two maps, and its results.
- The [viewer API](../docs/protocol/mokly-viewer-api.md) and the
  [shell fences](../docs/protocol/mokly-shell-fences.md): the host
  transport and its credential rule.
- [Frame probe wire](../docs/protocol/mokly-frame-probe-wire.md) and
  [frame probe](../docs/protocol/mokly-frame-probe.md).
- [Canvas selection](../docs/protocol/mokly-viewer-selection-canvas.md) and
  the [component inspector design](../docs/protocol/mokly-component-inspector-design.md).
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

- Frame probe wire version 4 → version 5. Moved in Milestone 6. Version 4 is
  deleted in Milestone 6. Consumers:
  - the shipped upgrade guide `docs/guides/start/upgrade.md`;
  - the frame probe and `postMessageAdapter` in `packages/frame`;
  - the earlier-version check that names pages of an earlier Mokly;
  - the frame tests in `packages/frame/tests` and `tests/`;
  - the wire and format docs and the cloud compatibility doc;
  - the cloud runbook `docs/ops/mokly-release-cutover.md`.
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
- **Location:** decision 2 of this plan, the design section "Viewer", `docs/protocol/mokly-viewer-selection.md:111-112`, and `docs/protocol/mokly-comparison-tree.md:12-14`.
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
- The questions that option I leaves open are decisions 13 and later.
  Numbers 10 to 12 name other items of the same conversation.
- The record of the question follows.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Implementation. The options check of decision 7 found it on 2026-12-01, and a second options check of the same day widened it.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-viewer-selection-canvas.md:17-21`, `packages/viewer/src/shell/use_canvas_selection.ts:152-181`, `packages/frame/src/probe/runtime.ts:165-186`, `examples/basic/src/components/action/action.mokly.tsx:63-81`.
- **Background:**
  - In Inspect, a click that follows a link in a frame opens the link's destination and selects nothing. The viewer puts the earlier selection back.
  - A host pick intercepts clicks before product links (`docs/protocol/mokly-frame-adapter.md:195`).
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
  (`plans/follow-ups/alignment-invalid-owner-gives-certain-match.md`).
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
- A `noscript` element counts, but its content does not. A scripting-enabled
  frame parses that content as text, and a script-free frame parses it as
  elements, so the numbers must not depend on it.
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
- The runtime check below covers what the build cannot see. A consumer
  script can change the page in a frame that runs scripts. A browser can
  parse some bytes differently.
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
- A control preview of Serve carries the map of its temporary document
  beside its usage, so element inspection works on edited props too.
- The viewer loads a map only on the first element interaction of a frame:
  a component selection, whose Elements row names the component's top
  element, the hover or the click inside a selected component of
  decision 2, an element pick, an element marker, an element highlight, or
  a scroll to an element. Design call (2026-12-01): a component selection
  loads the map, so that the keyboard path works after the first click. It keeps the map per document key. It reads the map through the
  host transport of decision 6 when the host gives one, and otherwise under
  the fetch rules of comparison documents.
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
  element under the pointer with each hover and click.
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
  `invalid-boundary`, and component inspection goes on. A consumer script or
  a parser difference that changes the page therefore cannot point the viewer
  at the wrong element. Design call (2026-11-30): a checksum beside the
  count, because a moved element keeps the count but shifts the numbers. The
  checksum is a short non-cryptographic hash, because the probe has no room
  for SHA-256 and the frame is not trusted anyway.
- The probe still sends only numbers, keys, and boxes. The viewer reads the
  tag, the classes, and the source from the map.
- Wire version 5 carries the element messages. Each peer accepts only its own
  version, as the wire contract requires, and a version 4 page shows the
  existing note that an earlier Mokly built it. Design call (2026-11-30):
  no version 4 session in the new viewer. The wire contract and the format
  rule allow one version, and the decision of 2026-11-27 applied that rule to
  version 3. Mokly Cloud then shows the publications of every earlier
  release, 0.24.0 included, with that note. The note goes when a release
  writes version 5 and the catalogue is published again.
- Before 1.0.0, a format takes at most one new number between two releases.
  When the live presence plan lands first in the same release window, this
  change adds its messages to that version 5, and the reverse.

### Viewer

- The canvas selection holds a frame, an instance, or an element. Under
  decision 2, a click on the selected component, or inside the component of
  the selected element, selects the element under the pointer. A click
  outside every component selects its element at once. Escape goes up one
  step, and hover outlines what the next click selects. Decision 7 sets which
  component decides when components nest or hold slot content, and
  decision 8 sets what a click on a link does.
- A frame without element details keeps today's clicks: a click selects a
  component, and a click on a link follows it. Design call (2026-12-01): the
  scope of element clicks exists only where the viewer can name elements.
- While Highlight components is on, a click selects components only, as
  today, and element clicks resume when it is off. Design call (2026-12-01):
  the switch is a component view, and its frame reports only the outlined
  components.
- Escape goes from an element to its parent element. From the top element
  of the owner it goes to the owner, and from a component it clears the
  selection, as today. Design call (2026-12-01): Escape follows the path
  that the Selection section draws, and the owner chip stays the quick way
  to the component.
- The element selection draws the instance selection visuals: the outline,
  the handles, a name tag, a size tag, and the padding redline. The name tag
  shows the tag name and the first class.
- Inspect's Selection section shows the selected element: its path from the
  owning component, its tag, `id`, and classes, its source location, and its
  size and box model. A chip names the owning component and selects it.
- An element selection clears when its frame is replaced, when its map is not
  available, or when the runtime check fails, as an instance selection clears.
- The compact layout's pill names the selected element, the word "in", its
  owner, and its left padding, such as `a.firna-view in Action padding 10`.
- A component's Selection section ends with an Elements row that names the
  component's top element as a button. A child that is the top element of a
  nested component shows and selects that component.
- The owner chip of an element outside every component names the screen,
  and its source is the screen's file without a line. The source of an
  element that a React render made names its owner first, such as
  `Action at src/components/toolbar/toolbar.mokly.tsx:27`.
- The hover outline of the element that the next click selects is a 1px
  outline with a soft tag. A phone draws no hover.
- While nothing is selected, the Selection section reads "Click an element
  on a frame to inspect it." Design call (2026-12-01): one hint that is
  true for every click, because an element has no props.
- Design calls of 2026-12-01 from the mockups: the element states live on
  the Canvas page `design/canvas/elements`, beside Inspect, because the
  Inspect page already holds five screens. Invoice becomes an HTML screen
  in the depicted catalogue, so a state can show an element's own template
  line. The mockups extend the design copies of the selection parts,
  because the `@mokly/ui` parts cannot draw an element before Milestone 8.
- Inspect's Selection section gives a keyboard path. The path from the owning
  component and the selected element's children are buttons, so a keyboard
  reader moves up and down from a selected component. Design call
  (2026-11-30): a keyboard path beside the clicks of decision 2, because the
  options check found none, and the Components section already gives one for
  instances.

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
- Each map holds a region table. For each region index it gives three
  values:
  - the kind: the entry root, an instance, or a slot;
  - the instance key or the slot key;
  - the placement among the regions with the same key.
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
  alignment and depends only on `mokly-model`. A host then links the
  matcher without the render core, and the core holds no code that no core
  path runs.
- No `mkc-` crate depends on a `mokly-*` crate today. The repository rules
  allow it, and the cloud's artifact compatibility page names the crate as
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
  table of `docs/protocol/cloud/catalogue-hosting.md:73-91` and the paths
  table of `docs/protocol/cloud/mokly-artifact-compatibility.md:137-152` gain
  a row.
- The receiver accepts the new files without a change. Each map counts toward
  the limit of 60,000 files for each upload.
- The contract fixtures that hold the export and the probe change, and
  `cargo xtask mokly-fixtures` regenerates them. The export archive must stay
  under 640 KiB, and it is about 513 KiB now.
- The runbook `docs/ops/mokly-release-cutover.md` covers the frame upgrade
  from version 4 to 5.
- Private catalogues read their maps, comparisons, and previous versions
  through the host transport, so the private artifact limit of
  `docs/protocol/cloud/viewer.md:29-55` narrows to the web fonts of
  comparison documents.
- Four follow-up items name that limit or its cause. The milestone that
  edits their protocol section updates each one, as the `plans` skill
  says:
  - `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`
    narrows to its blocked-cookie question;
  - `plans/follow-ups/private-comparison-overlay-blocks-current.md` goes
    with the overlay;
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
  nodes, collapses ASCII whitespace, and trims.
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
  read. Review item 80, option E, built in Milestone 7.

### Design calls of Milestone 5

The orchestrator made these calls on 2026-12-02. Each keeps a rule that the
decisions above already state.

- The viewer ignores a frame click whose instance key is null, before it
  changes any state, until Milestone 7 adds the element selection. Reason:
  the frame contract adds such clicks, and the viewer stays as it was when
  they sent no event.
- The frame probe keeps wire version 4 until Milestone 6. It sends no
  `element` and no click without an instance key, and only
  `sameOriginAdapter` gives the shared runtime its element inspection.
  Reason: wire version 5 is Milestone 6, and the version 4 schema needs a
  key on each click.

### Size and cost

- The example catalogue has 710 screen and component views, with a median of
  222 body elements and at most 786. Their maps, without source locations,
  are about 4.6 MB raw and 1.1 MB with gzip. The measurement is in
  `.context/json-views/element-counts.json`.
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
- [ ] Redraw the hover and the selected states of `design/canvas/elements`
      under Cal's answers to decisions 7 and 8, and rerun both mockup checks.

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
- [ ] Write the click rules that decisions 7 and 8 settle in
      `docs/protocol/mokly-viewer-element-selection.md`,
      `docs/protocol/mokly-viewer-selection-canvas.md`, and
      `docs/protocol/mokly-component-inspector-design.md`: the clicks on
      nested components and slot content, the clicks on links, the hover,
      and the component chip and source of slot content.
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

Carry the element messages across origins. The frame's part of the Inspect
mode of decision 8 waits for decisions 13 and later.

Design call (2026-12-02): pull request #642 on `main` took wire version 5
for the canvas pan over inactive frames, and keeps a version 4 session for a
page that an earlier Mokly built. The element messages go into the first wire
version that no release has shipped when this milestone merges: version 5
while no release has shipped it, else version 6. The adapter keeps every
earlier session that the wire page keeps, and such a session gets no element
inspection, as a version 4 session gets no plain-wheel pan.

- [ ] Add the element requests and events to `packages/frame/src/probe/schema.ts`
      and `packages/frame/src/probe/values.ts`, in the wire version of the
      design call above. Keep the earlier sessions of
      `docs/protocol/mokly-frame-probe-wire.md`, section "Earlier Probes".
- [ ] Add the element requests and events to the probe and to
      `postMessageAdapter`, with the element pick rule and the measurement
      of a list of elements.
- [ ] Raise the budget in `packages/frame/tests/probe_budget.test.ts` to the
      measured size of the built probe, rounded up to the next 256 bytes, as
      decision 4 chose. Add new private names to
      `packages/frame/scripts/probe-pool.mjs`.
- [ ] Remove the repeated size check from `tests/probe_inert.test.ts` under
      the removal rule of the `testing` skill, because
      `packages/frame/tests/probe_budget.test.ts` covers it.
- [ ] Update the frame tests and the browser specs for the new messages and
      for each kept earlier session.
- [ ] Update the follow-up items that name the latest wire version, such as
      step 4 of `plans/follow-ups/probe-nested-range-candidate-search.md`,
      and the items that name the size check of `tests/probe_inert.test.ts`
      as a budget check.
- [ ] When the element messages take a new wire version, add its "Upgrade to
      frame wire version" section to the shipped guide
      `docs/guides/start/upgrade.md`, beside the version 5 section, with the
      `external docs implementor`.
- [ ] Regenerate the cloud contract fixtures, which hold the probe bytes.

## Milestone 7: Element selection in the viewer

Depends on: 4, 6, 10

Load the maps, hold an element selection, and add the host features. This
milestone has no visible UI.

- [ ] Add the map path and the map reader, with its version gate and the
      content check that decision 9 chooses, beside the index and detail
      readers in `packages/viewer/src/catalogue`. The model package keeps
      only the generated map types, because it holds only the rules that
      the frame package and the viewer share.
- [ ] Load a frame's map on its first element interaction through the host
      transport when the host gives one, and keep it per document key.
- [ ] Send the map's count and checksum to the adapter, and handle a failed
      runtime check.
- [ ] Add the element selection to the reducer in
      `packages/viewer/src/shell/canvas_selection.ts`, with its clearing
      rules.
- [ ] Add `ElementRef`, the element hover and click events, and the element
      pick to `packages/viewer/src/host/types.ts` and the host bridge.
- [ ] Add element markers, element highlight, and scroll to an element,
      beside their instance forms in `packages/viewer/src/shell/frame_markers.ts`
      and `packages/viewer/src/shell/frame_inspection_controller.ts`.
- [ ] Accept an `ElementRef` only on a mounted frame of its document key, for
      markers, highlights, and scrolls.
- [ ] Keep a control render's element map as a file of its preview bundle in
      Serve, remove `elements` from the control render response, and read the
      map from the bundle on the first element interaction of the preview's
      frame. Update the controls contract and the map contract.
- [ ] Add viewer tests for the loader, the reducer, and the host features.

## Milestone 8: Element selection UI

Tags: ui

Depends on: 1, 7

Show element selection on the canvas and in Inspect, as the mockups draw it.

- [ ] Add the clicks of decisions 2 and 7 to the canvas: the second click,
      the first click outside every component, Escape, and the hover outline
      of the element that the next click selects.
- [ ] Add the Elements row to a component's Selection section, and change
      the empty hint in `packages/ui/src/inspect-selection/inspect-selection.tsx`
      to "Click an element on a frame to inspect it."
- [ ] Extend `CanvasSelection`, `InspectSelection`, `BoxModel`, and
      `SelectionPill` in `packages/ui/src` for an element.
- [ ] Wire the element details in `packages/viewer/src/shell/selection_details.ts`
      and the Inspect container.
- [ ] Show the state of a frame whose element details are not available.
- [ ] Update the section "Select on a frame" of the shipped guide
      `docs/guides/catalogue/details.md` for element selection, with the
      `external docs implementor`.
- [ ] Add browser specs for element selection in Serve, in a static build,
      and with `postMessageAdapter`.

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

- [ ] Option D: in the shared runtime, read the element from the browser's
      hit test before the instance read. During an element pick, a box limit
      of the instance read gives the pick's hover and click `key: null` and
      empty `boxes`, and the frame sends no `limit` event. A click on any
      numbered element reports it and stops its default action. A usage or
      marker failure still ends the pick.
- [ ] Write both changed rules in `docs/protocol/mokly-frame-elements.md`,
      section "Element Pick", and in the reuse rule of
      `docs/protocol/mokly-frame-probe-wire.md`.
- [ ] Add runtime tests for hover and click with targets outside and inside
      an instance that passes each of the three box limits. Delete
      `plans/follow-ups/element-pick-ends-on-instance-box-limit.md`.

## Milestone 15: Answered follow-up items

Depends on: none

Apply Cal's answers of 2026-12-02 to two follow-up items that the review of
the host transport branch raised.

- [ ] Option A of `plans/follow-ups/product-style-rules-without-a-writer.md`:
      delete the product style rules that no code writes, with a recorded
      search for each, and delete the item.
- [ ] Option B of `plans/follow-ups/related-lines-name-deleted-items.md`: fix
      the stale references to deleted items, check the follow-up references
      in `tests/markdown_links.test.ts`, and delete the item.

## Milestone 12: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record
      follow-up items under `plans/follow-ups/` for the rest, re-review
      once, and report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After the next release, publish a catalogue to a preview environment
      with the released CLI, and smoke-test element selection in the Mokly
      Cloud viewer.
- [ ] Record the web fonts of private comparison documents, which load
      without the catalogue cookie, as a follow-up item.
