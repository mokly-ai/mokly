# Element inspection

Status: Active. On branch `calummoore/json-data-views-mm0d`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says.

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
  previews.

Contract owners:

- A new page, `docs/protocol/mokly-element-map.md`: the map format, the
  element numbers, the runtime check, and the routes.
- A new page, `docs/protocol/mokly-frame-elements.md`: the element methods of
  the frame adapter and their rules.
- A new page, `docs/protocol/mokly-viewer-element-selection.md`: element
  selection on the canvas, and the host features that decision 5 chooses.
- [Frame probe wire](../docs/protocol/mokly-frame-probe-wire.md) and
  [frame probe](../docs/protocol/mokly-frame-probe.md).
- [Canvas selection](../docs/protocol/mokly-viewer-selection-canvas.md) and
  the [component inspector design](../docs/protocol/mokly-component-inspector-design.md).
- [Artifact paths](../docs/protocol/mokly-artifact-paths.md),
  [shell delivery](../docs/protocol/mokly-shell-delivery.md),
  [static build](../docs/protocol/mokly-export.md), and
  [format versions](../docs/protocol/mokly-format-versions.md).
- The cloud's [artifact compatibility](../docs/protocol/cloud/mokly-artifact-compatibility.md)
  and [catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md).
- The READMEs of `packages/frame`, `packages/viewer/src/shell`,
  `packages/ui`, `crates/mokly-html`, `crates/mokly-server`, and
  `crates/mokly-static`, and the [Rust core architecture](../docs/architecture/rust-core.md).

Replaced ways:

- Frame probe wire version 4 → version 5. Moved in Milestone 6. Version 4 is
  deleted in Milestone 6. Consumers:
  - the frame probe and `postMessageAdapter` in `packages/frame`;
  - the earlier-version check that names pages of an earlier Mokly;
  - the frame tests in `packages/frame/tests` and `tests/`;
  - the wire and format docs and the cloud compatibility doc;
  - the cloud runbook `docs/ops/mokly-release-cutover.md`.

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

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-viewer-selection-canvas.md:10-28`, `packages/viewer/src/shell/use_canvas_selection.ts:156-181`.
- **Background:**
  - In Inspect, a click on a frame selects the innermost component instance under the pointer. The selected tab of the right panel sets what a click does.
  - At most one instance or one frame is selected at a time. Inspect's Selection section shows the selected instance.
  - The product direction names Figma as the comparison point (`docs/product-direction.md:3-6`). In Figma, a click selects a layer, and a double-click selects a layer inside it.
  - The compact layout has no keyboard modifiers on a touch screen.
  - Inspect's Components section already selects an instance from a list (`docs/protocol/mokly-component-explorer.md:115-126`), so a keyboard can select instances.
- **Problem:** No rule says how a reader chooses an element, rather than its component, on a frame.
- **Impact if no action:** The mockups, the docs, and the selection code cannot start.
- **Root question:** How does a reader choose a plain element, and still reach its component, with a mouse, a touch screen, or the keyboard? The options check of 2026-11-30 widened the question from a pointer on a frame.
- **Options:**
  - **A.** Alt-click (Option-click) selects the element under the pointer. A plain click still selects the component. The modifier is hidden, and a touch screen has no equivalent. Effort: Medium.
  - **B.** A click selects the innermost component, as now. A double-click selects the element under the pointer. The Selection section shows the path from the component to the element, and Escape goes up one step. Each element needs a second click. A double-click also selects a word in the frame unless the runtime cancels it, and it can zoom on a touch screen. Effort: Medium.
  - **C.** A canvas control turns on element selection. While it is on, a click selects the element under the pointer. The control adds a mode that the reader must turn off. Effort: Medium.
  - **D.** A click selects the element under the pointer. The Selection section shows the element first and its component above it, with a link to the component. The component's props move one step away from every click. Effort: Medium.
  - **E.** A new right-panel tab, such as Elements, sets clicks to select elements, under the rule that the tab sets what a click does. Component props and element details then live in separate tabs. Effort: Large.
  - **F.** A click selects the innermost component under the pointer, as now. A click on the selected component, or inside the component of the selected element, selects the element under the pointer. A click outside every component selects its element at once. Escape goes up one step, and hover outlines what the next click selects. Two separate clicks or taps give B's result with no double-click. A reader who clicks a selected component again gets an element, not the same component. Effort: Medium.
  - **G.** Inspect's Components section also lists each component's own elements under its instance, with the screen's own elements first. A row selects its element, and the canvas click stays as it is. It gives a keyboard and a touch path with no new gesture. The reader must find the element in a list, and the list waits for the map. Effort: Medium.
  - **H.** A right-click on a frame opens a menu of the element under the pointer, its ancestors, and its component, like the Select layer menu of Figma. A plain click still selects the component. It replaces the browser's own menu in the frame while Inspect is open, and a long press on a touch screen does not open it reliably. Effort: Medium.
- **Left out:** Element details on hover only, with no selection: it fails the goal, because a comment or an agent reference needs a chosen element. A keyboard step on the canvas alone, such as Enter for a child: it cannot choose the element under the pointer, so it is a part of each option, not an option.
- **Wider fix:** None. This is a design question, not a class of defect.
- **Previous examples:** `design/canvas/inspect/selection` draws the current component selection. Its empty Selection text already reads `Click an element on a frame to see its props.`
- **Related:** Decision 3 sets what a host keeps of the chosen element. Decision 5 sets whether a host can pick an element. A host pick of an element ends on one click in every option.
- **Recommendation:** F, after the options check. The first recommendation was B. F keeps today's first click and works with a mouse and a touch screen. It needs no double-click, which selects text in the frame.
- **Action:** ask the user, because each option changes the canvas selection requirement, and each trades discoverability against an extra step or a mode.

### 3. Whether an element reference survives a later build

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-instances.md:53-87`, `docs/protocol/cloud/screen-comments.md:12-27`.
- **Background:**
  - An instance key survives prop, style, order, and layout edits (`docs/protocol/mokly-instances.md:53-87`). A comment on an instance can follow later builds.
  - An element number changes when an element is added or removed earlier in the page.
  - Mokly Cloud shows each publication from a separate origin, so it cannot read the page. It learns about elements only from the map and the frame probe.
  - Item 2 of workspace W-297 asks what a comment attaches to. Cal asked there for comments on any element, with a point as the fallback.
  - The cloud's draft comments contract marks a thread outdated when its view changes, and offers View original (`docs/protocol/cloud/screen-comments.md:37-44`). So "gone" is a useful answer.
- **Problem:** No rule says whether a host can find the same element in a later build.
- **Impact if no action:** A comment on an element stays on one publication, or the comments work invents its own matching from the map.
- **Root question:** How does a host find the same element in a later build, or learn that it is gone, without reading the page? The options check of 2026-11-30 added "or learn that it is gone", so that no option trades a wrong match for more matches.
- **Options:**
  - **A.** A reference holds the view, its document key, and the element number. It resolves only on the same document. A host that needs a lasting anchor uses the owning instance. A style or text edit changes the document key, so it detaches every reference of the view. Effort: Small.
  - **B.** The core gives each element a key. The key is a digest of the element's owner scope and its tag path inside that scope. The owner scope is the owning instance or the entry, with the receiving slot. The tag path counts only the scope's own elements, by tag name and position among siblings with the same tag. The viewer exports `resolveElement`, which returns present, changed, or missing. It compares the key and a fingerprint of the tag, the `id`, and the `class`. An insert before the element among siblings with the same tag and class, such as list rows, moves the reference to a neighbour, and it still resolves present. Effort: Medium.
  - **C.** The map gives each element its parent, tag, `id`, and `class`, but no key. The viewer exports a pure `resolveElement` that matches a stored element description against a new map with the same rules as B. A server cannot compare references without the viewer. Effort: Medium.
  - **D.** Only an element that the author names gets a lasting key, through its `id` or a reserved `mokly-element` attribute. Every other element gets A. Authors must name each element that reviewers may comment on. Effort: Medium.
  - **E.** The core writes one structure digest into each map, over the rows without their source locations. A reference holds the element number and this digest. It resolves present only in a later map of the same view with the same digest, and missing otherwise. It survives style, text, and source-line edits, and it never names a different element. An element added or removed anywhere in the view detaches every element reference of the view. Effort: Small.
  - **F.** The core writes a structure digest for each owner region of a view: the tag, `id`, `class`, and parent of the region's own elements, with each nested region as one placeholder. A reference holds the region's owner, the element's position in the region, and the digest. The owner is the entry, an instance key, or a slot key. The reference resolves present when a later view has the same owner with the same digest. It resolves changed when the owner exists with another digest, so the host can fall back to the owning instance. Otherwise it resolves missing. It survives every edit outside the element's own region and never names a different element. An element added or removed in the same region, such as a new list row, detaches every reference of that region. Effort: Medium.
- **Left out:** Anchoring by the element's text, which fails for elements without text, such as images and empty containers. A text digest in B's fingerprint is a variant of B. It costs one digest for each element in every map. Anchoring by source location, carried across commits through the Git diff: React renders have no element location, and the product direction names React mockups as the main audience, so it fails the goal. An alignment of the old and the new map, such as a diff of each region's children: it must guess among identical siblings, as B does, at a higher cost.
- **Wider fix:** None. This is a design question, not a class of defect.
- **Previous examples:** The instance key algorithm and `resolveInstance` solve the same question for instances, and they allow no match by DOM proximity (`docs/protocol/mokly-instances.md:108-112`). The region pairing contract says that a wrong pair is worse than no pair (`docs/protocol/mokly-comparison-region-pairing.md:43-46`).
- **Related:** W-297 item 2: options B and F make its exact-element option possible. Decision 2 sets how a reader chooses the element that a reference names. Decision 5: when the host features wait, this decision can wait with them. Options B, D, E, and F add map fields, so a later choice needs element map version 2, a release, and a rebuild of each catalogue.
- **Recommendation:** F, after the options check. The first recommendation was B. F costs the same as B, survives every edit outside the element's own region, and never names a different element, as the rules in force for instances and regions require.
- **Action:** ask the user, because F fixes a reference format before the comments design, A defers the cost to the comments work, and B and F trade wrong matches against detached references.

### 4. How much the frame probe script may grow

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-frame-probe.md:91-94`, `docs/protocol/mokly-export-browser.md:39`, `packages/frame/tests/probe_budget.test.ts:6-13`, `tests/probe_inert.test.ts:16-19`.
- **Background:**
  - The built frame probe must stay within 11,264 bytes, minified and uncompressed. The decision in force says "11 KiB, not 10 KiB, because the canvas input and the focus events need the room."
  - The built probe is 11,256 bytes, 8 bytes under the budget. A string pool and Terser already shrink it.
  - Element inspection adds element hit testing, element numbers, element measurement, and the runtime check to the probe.
  - The live presence plan on the branch `calummoore/live-channel-foundation-implementation-n1hi` also adds a `canvas-pointer` event to the probe within the same budget.
  - Mokly Cloud serves the script with gzip or Brotli (`docs/protocol/cloud/catalogue-delivery.md:84-117`). The probe is 5,857 bytes with gzip at level 9. The string pool saves 2,464 raw bytes but only 58 gzip bytes.
- **Problem:** The probe has no room for element inspection.
- **Impact if no action:** The probe budget tests fail, and cross-origin hosts get no element inspection.
- **Root question:** How do cross-origin hosts get element inspection while the script in every published page stays small? The options check of 2026-11-30 widened the question from the number of the size rule to what the rule measures.
- **Options:**
  - **A.** Raise the budget to 13 KiB (13,312 bytes). This gives room for this change and for the presence pointer. Effort: Small.
  - **B.** Raise the budget to the measured size after this change, rounded up to the next 256 bytes. The next probe change raises it again. Effort: Small.
  - **C.** Keep 11 KiB, and shrink the existing probe code to make room. Nobody knows yet whether 1 to 2 KiB can go without weakening the checks. Effort: Large.
  - **D.** Keep 11 KiB for the probe, and load a second script for element inspection on the first element request. This adds a second request, a second budget, and a second script to the publication boundary. The probe contract also forbids a network request from the script (`docs/protocol/mokly-frame-probe.md:91-92`), so D changes that rule too. Effort: Medium.
  - **E.** Remove the budget. A browser caches the script once for each origin, so its size barely affects page loads. The guard that keeps the in-page code small and reviewable goes. Effort: Small.
  - **F.** Measure the budget as the gzip size of the built probe at a fixed level, with a ceiling of 7 KiB (7,168 bytes). This leaves 1,311 bytes, about the room of A, and it limits the bytes that browsers download from Mokly Cloud. The string pool no longer decides whether the probe fits, so a later change can remove it. A host that serves files without compression sends raw bytes that the budget no longer limits. Effort: Small.
- **Left out:** Hit testing on the host: the probe would still walk and measure every element to send their boxes, so it saves no probe bytes, and each geometry change would send a large message. Element inspection for same-origin hosts only, with Milestone 6 left for later: Mokly Cloud then gets no element inspection, so it fails the goal.
- **Wider fix:** None. The budget is the guard, and this item sets its value.
- **Previous examples:** The budget rose to 9 KiB in PR #76, and from 9 KiB to 11 KiB in PR #488 on 2026-11-24 for the canvas input and focus events.
- **Related:** Milestone 6 waits for this answer. The live presence plan states the 11,264-byte budget too.
- **Recommendation:** F, after the options check. The first recommendation was A. F limits what browsers download, gives about the same room as A, and frees the string pool.
- **Action:** ask the user, because each option changes the budget decision in force or the probe's delivery.

### 5. Whether hosts get element features in this change

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `packages/viewer/src/host/types.ts:24-102`, `docs/protocol/mokly-viewer-markers.md:5-15`.
- **Background:**
  - The public viewer API gives hosts instance events, an instance pick, and instance markers. The marker contract says that point and region annotations are outside it.
  - Mokly Cloud's app passes no inspection feature to the viewer today (`packages/app/src/viewer/published.web.tsx:140-150`). The comments work of W-297 will be the first host that uses them.
  - Decision 1 chose the element map. Its text named comments on any element as a result, but it did not choose a host API.
  - Each published catalogue carries the frame probe and the maps of the CLI that built it. A change to them needs a new wire or map number, a release, and a rebuild of each catalogue. The viewer's host API lives in the workspace package, which Mokly Cloud uses directly.
  - W-297 item 2 is open, and Cal asked there for a point fallback. The marker contract leaves points out, so the comments work changes the host API in every option.
- **Problem:** No rule says which element features this change gives to hosts.
- **Impact if no action:** Milestones 6 and 7 and decision 3 cannot be sized.
- **Root question:** How do hosts, such as Mokly Cloud's comments and a later agent chat, read, pick, mark, and keep a reference to any element, with no second change to the files that each published catalogue carries? The options check of 2026-11-30 split the question by where each part lives.
- **Options:**
  - **A.** This change adds element events, an element pick, element markers, element highlight, and scroll to an element, with the reference of decision 3. They follow the contracts of the instance features. The comments work then needs no Mokly code for element pins, but it still adds its point fallback. The API ships before any host uses it. Effort: Large.
  - **B.** This change keeps elements inside the viewer's own shell: selection and Inspect only. The comments work adds the host features that it needs, and decision 3 moves there. Those features then need a new wire or map number, a release, and a rebuild of each catalogue. Effort: Small.
  - **C.** This change adds element hover and click events only, so that a host can read the element under the pointer. The pick, the markers, and decision 3 wait for the comments work, with the cost of B. Under decision 2's option F, the click event can name another element than the one that the reader selects. Effort: Small.
  - **D.** The wire and the map carry every part that host features need now: the element pick rule, element measurement for a list of numbers, and decision 3's fields. This change ships the element events, the element pick, and `resolveElement`. Element markers wait for the comments work, which designs them with its point fallback. They then need viewer work only, with no new wire or map number. Effort: Medium.
  - **E.** The viewer reports the shell's canvas selection, a frame, an instance, or an element, to the host on each change. A host reads the element that the reader chose and sees in Inspect, for an agent reference or a comment, with no pick. The instance selection becomes public too. No markers and no lasting reference come with it, so decision 3 waits with the cost of B. Effort: Medium.
- **Left out:** Host-drawn pins in the `stageOverlay` slot, placed from an exposed element measurement: only the viewer sees the refresh triggers of the marker contract, such as pan, zoom, and frame scroll, so host pins drift.
- **Wider fix:** None. This is a design question, not a class of defect.
- **Previous examples:** Pull request #76 (`d7b0ac356`) added the instance pick with the embeddable viewer. Pull request #84 (`adac9e1d5`) added multi-instance highlights and markers. Both came before any host used them.
- **Related:** Decision 3 waits for this answer when it is B, C, or E. Decision 2 covers the shell's own selection in every option, and option C conflicts with decision 2's option F.
- **Recommendation:** D, after the options check. The first recommendation was A. D puts every part that a published catalogue carries into this change, so later host work needs no rebuild of each catalogue. It defers only the markers, which are viewer code and wait on the comments design.
- **Action:** ask the user, because each option except B adds public API at a boundary that no requirement covers, and the options trade API before its first host against a later rebuild of each catalogue.

## Design

### Terms

- **Element map:** one JSON file for one view. It lists the elements of the
  page body and their details.
- **Element number:** the position of an element in the map, counted from 0.
- **Owner region:** the innermost instance, slot, or root region that holds
  an element, as the
  [comparison contract](../docs/protocol/mokly-comparison.md#tree-model)
  defines ownership. Content outside every region belongs to the screen.
- **Element reference:** what a host keeps of a chosen element. Decision 3
  sets its fields.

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
  each extra attribute grows every map.

### Element numbers

- The numbers count every element in the tree under `body`, in tree order,
  without `body` itself. HTML, SVG, and MathML elements count.
- A `template` element counts, but its content does not, because a browser
  keeps that content outside the tree.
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
  the interaction that decision 2 chooses, or a host feature that decision 5
  chooses. It uses the fetch and credential rules of comparison documents and
  keeps the map per document key.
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
  element for hover, for a click, and for the interaction that decision 2
  chooses.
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
  version 3. Mokly Cloud then shows publications of 0.23.0 and earlier with
  that note. The note goes when a release writes version 5 and the catalogue
  is published again.
- Before 1.0.0, a format takes at most one new number between two releases.
  When the live presence plan lands first in the same release window, this
  change adds its messages to that version 5, and the reverse.

### Viewer

- The canvas selection holds a frame, an instance, or an element. Decision 2
  sets how a reader selects an element. The element selection draws the
  instance selection visuals: the outline, the handles, a name tag, a size
  tag, and the padding redline. The name tag shows the tag name and the first
  class.
- Inspect's Selection section shows the selected element: its path from the
  owning component, its tag, `id`, and classes, its source location, and its
  size and box model. A chip names the owning component and selects it.
- An element selection clears when its frame is replaced, when its map is not
  available, or when the runtime check fails, as an instance selection clears.
- The compact layout's pill names the selected element.
- Inspect's Selection section gives a keyboard path. The path from the owning
  component and the selected element's children are buttons, so a keyboard
  reader moves up and down from a selected component. Design call
  (2026-11-30): a keyboard path in every option of decision 2, because the
  options check found none, and the Components section already gives one for
  instances.

### Public API

- Decision 5 sets which element features this change gives to hosts. With
  any option but B, `@mokly/viewer` exports an `ElementRef` with the scope
  fields of `InstanceRef`, the element number, and the fields that
  decision 3 adds.
- With option A or D, hover and click events report the element under the
  pointer beside the instance. `startPick` takes an element target, and
  `onPickEnd` reports the picked element. With option A, a `ViewerMarker`
  can also name an element, and hosts can highlight and scroll to elements.
- With option D, wire version 5 and the map also carry what element markers
  will need, so that the comments work adds viewer code only.
- The docs milestone sets the exact types.
- Mokly Cloud's app passes no inspection feature to the viewer today
  (`packages/app/src/viewer/published.web.tsx:140-150`), so it needs no
  change for this plan.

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

Draw element selection in the design catalogue, in both viewports, for the
interaction that decision 2 chooses. The page `design/canvas/inspect` already
renders five screens, so the element states go to a new child page.

- [ ] Add the child page `design/canvas/inspect/elements` with its
      `_folder.json` and entry module, linked from `design/canvas/inspect`.
- [ ] Draw an element selected inside a selected component on Mobile · Light,
      with Inspect open at the Selection section. Draw the outline, the
      handles, the name tag, the size tag, and the padding redline.
- [ ] Draw the Selection section of an element:
  - [ ] the path from the owning component, and the tag, `id`, and classes;
  - [ ] the source location of an HTML element, and the owner's source for a
        React element;
  - [ ] the size and the box model.
- [ ] Draw the way to select an element that decision 2 chooses, such as the
      hover outline of the element that the next click would select.
- [ ] Draw the keyboard path of the Selection section: the path buttons and
      the child element buttons.
- [ ] Draw a frame whose element details are not available, with component
      inspection still working.
- [ ] Draw the compact layout's pill for a selected element.
- [ ] Extend the shared design parts `examples/basic/specs/design/canvas/parts/selection.tsx`
      and `examples/basic/specs/design/canvas/parts/inspect_selection.tsx`,
      with their styles under `examples/basic/design-library`.
- [ ] Run the mockup check named in `AGENTS.md`. Smoke-test the changed pages
      through `npm run dev`.
- [ ] Update the design and the TODOs of this plan for each problem that the
      mockups show.

## Milestone 2: Documentation and protocol

Depends on: 1

Write the requirements and the decisions in force for the work below. Each
new or changed page whose behaviour is not built yet starts with a status line
that links the milestone that builds it.

- [ ] Add `docs/protocol/mokly-element-map.md`: the map format and version,
      the element numbers, the route in Serve and the static build, and the
      fetch rules.
- [ ] Add `docs/protocol/mokly-frame-elements.md`: the element methods of a
      mounted frame, the runtime check, the boxes and box model of an
      element, and their errors. Link it from `docs/protocol/mokly-frame-adapter.md`,
      which is at the 250-line cap.
- [ ] Add the version 5 section to `docs/protocol/mokly-frame-probe-wire.md`.
      Update `docs/protocol/mokly-frame-probe.md` and
      `docs/protocol/mokly-export-browser.md` with the element rules and the
      budget that decision 4 sets.
- [ ] Add `docs/protocol/mokly-viewer-element-selection.md`: element selection
      under decision 2, with its keyboard path, and the host features and the
      element reference under decisions 3 and 5. Link it from
      `docs/protocol/mokly-viewer-selection.md`, which is near the cap, from
      `docs/protocol/mokly-viewer-selection-canvas.md`, and from
      `docs/protocol/mokly-viewer-markers.md`.
- [ ] Update `docs/protocol/mokly-component-inspector-design.md` with the
      element Selection section and the new artboards.
- [ ] Update `docs/protocol/mokly-viewer-api.md` with the element types.
- [ ] Update `docs/protocol/mokly-artifact-paths.md`,
      `docs/protocol/mokly-shell-delivery.md`, `docs/protocol/mokly-export.md`,
      and `docs/protocol/mokly-component-controls.md` with the map route.
- [ ] Update `docs/protocol/mokly-format-versions.md` with element map 1 and
      wire 5.
- [ ] Update `docs/protocol/cloud/mokly-artifact-compatibility.md`,
      `docs/protocol/cloud/catalogue-hosting.md`, and
      `docs/ops/mokly-release-cutover.md`.
- [ ] Update the data flow of `docs/architecture/rust-core.md`, and split it
      if it passes 250 lines.
- [ ] Add the new pages to `docs/protocol/README.md`.

## Milestone 3: Element maps in the core

Depends on: 2

Build the map of each screen and component view from the normalized composed
tree, and keep it with its document. Nothing delivers it yet.

- [ ] Add the element map type to `crates/mokly-model`, regenerate the
      TypeScript types with `cargo xtask generate-types`, and check them with
      `cargo xtask check-generated-types`.
- [ ] Build the rows after `normalization::composed` in
      `crates/mokly-graph/src/rendering.rs`, under the numbering rules: tag,
      namespace, parent, owner region from the region annotations, `id`,
      `class`, and `Element.source`.
  - [ ] Skip `template` content and `noscript` content.
  - [ ] Leave out the map of a view with more than 1,000,000 elements.
- [ ] Compute the element count and the tag checksum.
- [ ] Add the reference data that decision 3 chooses: element keys for B, one
      structure digest for E, or the region digests for F.
- [ ] Keep the map in the document's `Artifact`
      (`crates/mokly-graph/src/cache.rs:20`) and in the render store entry,
      and raise the render store entry version.
- [ ] Add tests for the numbering rules, the owner regions, HTML and React
      sources, saved slots, foster-parented content, and repeated
      placements.
- [ ] Measure the cost on the example and with `npm run benchmark:large`.
      Save the numbers under `.context/element-inspection/`.

## Milestone 4: Map delivery

Depends on: 3

Serve, `build`, and `publish` deliver the maps, and the cloud fixtures follow.

- [ ] Add the map route helpers to `crates/mokly-model/src/routes.rs` and
      `@mokly/model`.
- [ ] Answer `mokly-viewer/elements/<documentKey>.json` in Serve, beside the
      route dispatch of `crates/mokly-server/src/application.rs`, with
      rendering on request and 404 for unknown keys.
- [ ] Write the maps in the static build, beside the documents in
      `crates/mokly-static/src/assembly.rs`, with the ownership inventory
      and the deployment identity.
- [ ] Carry the map of a control preview with its usage.
- [ ] Add a reader for the map to `@mokly/model`, with its version gate.
- [ ] Regenerate the cloud contract fixtures with `cargo xtask mokly-fixtures`,
      and commit them.
- [ ] Add tests for the routes, the static output, and the reader.

## Milestone 5: Same-origin element inspection

Depends on: 2

Add element support to the shared event runtime and to `sameOriginAdapter`.
Serve and the static build use this adapter.

- [ ] Add the element methods to the `MountedFrame` interface in
      `packages/frame/src/frame_adapter.ts` as optional methods, so a custom
      adapter can omit them.
- [ ] Find and number the element under the pointer in the shared runtime,
      beside the instance hit test in `packages/frame/src/probe/runtime.ts`.
- [ ] Measure an element's boxes and box model, and scroll it into view, with
      the clipping rules of `packages/frame/src/probe/clipping.ts`.
- [ ] Add the runtime check: the element count and the tag checksum.
- [ ] Add frame tests and a browser spec with the same-origin adapter.

## Milestone 6: Frame probe wire version 5

Depends on: 5

Carry the element messages across origins. This milestone waits for
decision 4.

- [ ] Add version 5 to `packages/frame/src/probe/schema.ts` and
      `packages/frame/src/probe/values.ts`, and delete version 4.
- [ ] Add the element requests and events to the probe and to
      `postMessageAdapter`, with the pick rule and the list measurement when
      decision 5 needs them.
- [ ] Move the earlier-version check in
      `packages/frame/src/adapters/earlier_probe.ts` from version 3 to
      version 4.
- [ ] Set the budget of decision 4 in
      `packages/frame/tests/probe_budget.test.ts`, and add new private names
      to `packages/frame/scripts/probe-pool.mjs`.
- [ ] Remove the repeated size check from `tests/probe_inert.test.ts` under
      the removal rule of the `testing` skill, because
      `packages/frame/tests/probe_budget.test.ts` covers it.
- [ ] Update the frame tests and the browser specs that name version 4.
- [ ] Regenerate the cloud contract fixtures, which hold the probe bytes.

## Milestone 7: Element selection in the viewer

Depends on: 4, 6

Load the maps, hold an element selection, and add the host features. This
milestone has no visible UI.

- [ ] Load a frame's map on its first element interaction, under the fetch
      and credential rules of comparison documents, and keep it per
      document key.
- [ ] Send the map's count and checksum to the adapter, and handle a failed
      runtime check.
- [ ] Add the element selection to the reducer in
      `packages/viewer/src/shell/canvas_selection.ts`, with its clearing
      rules.
- [ ] Add the host features that decision 5 chooses to
      `packages/viewer/src/host/types.ts` and the host bridge, such as
      `ElementRef`, the element events, the element pick, the selection
      event, and element markers.
- [ ] Export `resolveElement` when decision 3 chooses B, C, E, or F.
- [ ] Add viewer tests for the loader, the reducer, and the host features.

## Milestone 8: Element selection UI

Tags: ui

Depends on: 1, 7

Show element selection on the canvas and in Inspect, as the mockups draw it.

- [ ] Add the element interaction of decision 2 to the canvas.
- [ ] Extend `CanvasSelection`, `InspectSelection`, `BoxModel`, and
      `SelectionPill` in `packages/ui/src` for an element.
- [ ] Wire the element details in `packages/viewer/src/shell/selection_details.ts`
      and the Inspect container.
- [ ] Show the state of a frame whose element details are not available.
- [ ] Add browser specs for element selection in Serve, in a static build,
      and with `postMessageAdapter`.

## Milestone 9: Verification, commit, review, and pull request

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
