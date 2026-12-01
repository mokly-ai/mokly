# Element inspection

Status: Active. On branch `calummoore/json-data-views-mm0d`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. Cal answered every decision by 2026-12-01.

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
  the hover or the click inside a selected component of decision 2, an
  element pick, an element marker, an element highlight, or a scroll to an
  element. It keeps the map per document key. It reads the map through the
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
  step, and hover outlines what the next click selects.
- The element selection draws the instance selection visuals: the outline,
  the handles, a name tag, a size tag, and the padding redline. The name tag
  shows the tag name and the first class.
- Inspect's Selection section shows the selected element: its path from the
  owning component, its tag, `id`, and classes, its source location, and its
  size and box model. A chip names the owning component and selects it.
- An element selection clears when its frame is replaced, when its map is not
  available, or when the runtime check fails, as an instance selection clears.
- The compact layout's pill names the selected element.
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
  the package's own failure state with Try again. Design call
  (2026-12-01): no app overlay for a failed private read, because the
  package's failure state already names the failure and offers Try again.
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
renders five screens, so the element states go to a new child page. Then
update the cloud mockups that draw the private comparison overlay, which
decision 6 removes.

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
- [ ] Draw the hover outline of the element that the next click selects,
      inside a selected component, and an element selected by a first
      click outside every component.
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
- [ ] Update the cloud mockups that draw a private comparison as blocked, so
      that a private comparison draws as a public one does:
  - [ ] `ComparisonOverlay` in
        `docs/mockups/src/screens/product/viewer/published-slots.tsx`, and
        `comparisonBlocked` in
        `docs/mockups/src/screens/product/viewer/screen.tsx` and
        `docs/mockups/src/screens/product/viewer/published-viewer.tsx`;
  - [ ] `ViewerStandaloneComparisonScreen` in
        `docs/mockups/src/screens/product/viewer/standalone-screen.tsx`, and
        the `comparison` state of
        `docs/mockups/src/entries/product/viewer/standalone/catalogue.mockup.tsx`;
  - [ ] their tests in `docs/mockups/src/_tests_/folio.test.ts` and
        `docs/mockups/src/_tests_/viewer-recovery.spec.ts`, under the removal
        rule of the `testing` skill.
- [ ] Run the cloud mockup check that `docs/mockups/README.md` gives.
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
      budget rule of decision 4: the budget follows the measured size,
      rounded up to the next 256 bytes.
- [ ] Add `docs/protocol/mokly-viewer-element-selection.md`: the clicks of
      decision 2 with the keyboard path, the element events, the element
      pick, element markers, element highlight, and scroll to an element.
      Link it from
      `docs/protocol/mokly-viewer-selection.md`, which is near the cap, from
      `docs/protocol/mokly-viewer-selection-canvas.md`, and from
      `docs/protocol/mokly-viewer-markers.md`.
- [ ] Update `docs/protocol/mokly-component-inspector-design.md` with the
      element Selection section and the new artboards.
- [ ] Add `docs/protocol/mokly-element-references.md`: the element
      reference, the region table, the text digest, the alignment of two
      maps with its results, its integer weights and thresholds, and the
      alignment crate as its one implementation.
- [ ] Update `docs/protocol/mokly-viewer-api.md` with the element types and
      the host transport.
- [ ] Update the credential rules of `docs/protocol/mokly-shell-fences.md`
      and `docs/protocol/mokly-export-delivery.md` for the host transport.
- [ ] Update `docs/protocol/mokly-artifact-paths.md`,
      `docs/protocol/mokly-shell-delivery.md`, `docs/protocol/mokly-export.md`,
      and `docs/protocol/mokly-component-controls.md` with the map route.
- [ ] Update `docs/protocol/mokly-format-versions.md` with element map 1 and
      wire 5.
- [ ] Update `docs/protocol/cloud/mokly-artifact-compatibility.md` with the
      map paths, the host transport, and the alignment crate as a
      documented export. Update `docs/protocol/cloud/catalogue-hosting.md`
      and `docs/ops/mokly-release-cutover.md`.
- [ ] Narrow the private artifact limit of `docs/protocol/cloud/viewer.md`
      to the web fonts of comparison documents, and remove its overlay rule.
      Update the sources of `docs/protocol/cloud/viewer-host.md` with the
      transport.
- [ ] Update the follow-up items that name the private artifact limit or its
      cause, in the same commit as the cloud doc edits:
  - [ ] narrow
        `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`
        to its blocked-cookie question, with decision 6 and its date;
  - [ ] link the transport from
        `plans/follow-ups/private-frames-break-after-cookie-expiry.md` and
        `plans/follow-ups/viewer-credential-rule.md`;
  - [ ] note decision 6 in
        `plans/follow-ups/private-comparison-overlay-blocks-current.md`,
        which Milestone 11 deletes.
- [ ] Update the data flow and the crate table of
      `docs/architecture/rust-core.md` with the maps and the
      `mokly-element-match` crate, and split it if it passes 250 lines.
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
- [ ] Add the 32-bit digest of each element's own text to its row, and the
      region table to the map, as decision 3 needs.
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

Carry the element messages across origins.

- [ ] Add version 5 to `packages/frame/src/probe/schema.ts` and
      `packages/frame/src/probe/values.ts`, and delete version 4.
- [ ] Add the element requests and events to the probe and to
      `postMessageAdapter`, with the element pick rule and the measurement
      of a list of elements.
- [ ] Move the earlier-version check in
      `packages/frame/src/adapters/earlier_probe.ts` from version 3 to
      version 4.
- [ ] Raise the budget in `packages/frame/tests/probe_budget.test.ts` to the
      measured size of the built probe, rounded up to the next 256 bytes, as
      decision 4 chose. Add new private names to
      `packages/frame/scripts/probe-pool.mjs`.
- [ ] Remove the repeated size check from `tests/probe_inert.test.ts` under
      the removal rule of the `testing` skill, because
      `packages/frame/tests/probe_budget.test.ts` covers it.
- [ ] Update the frame tests and the browser specs that name version 4.
- [ ] Regenerate the cloud contract fixtures, which hold the probe bytes.

## Milestone 7: Element selection in the viewer

Depends on: 4, 6, 10

Load the maps, hold an element selection, and add the host features. This
milestone has no visible UI.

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
- [ ] Add viewer tests for the loader, the reducer, and the host features.

## Milestone 8: Element selection UI

Tags: ui

Depends on: 1, 7

Show element selection on the canvas and in Inspect, as the mockups draw it.

- [ ] Add the clicks of decision 2 to the canvas: the second click, the
      first click outside every component, Escape, and the hover outline
      of the element that the next click selects.
- [ ] Extend `CanvasSelection`, `InspectSelection`, `BoxModel`, and
      `SelectionPill` in `packages/ui/src` for an element.
- [ ] Wire the element details in `packages/viewer/src/shell/selection_details.ts`
      and the Inspect container.
- [ ] Show the state of a frame whose element details are not available.
- [ ] Add browser specs for element selection in Serve, in a static build,
      and with `postMessageAdapter`.

## Milestone 9: Element reference alignment

Depends on: 3

Add the one implementation of the map alignment of decision 3, for hosts
such as Mokly Cloud's server. No Mokly path runs it.

- [ ] Add the crate `crates/mokly-element-match`, which depends only on
      `mokly-model`, with its README in the order of the `documentation`
      skill. Build it.
- [ ] Pair regions by key and placement.
- [ ] Inside each pair, anchor unchanged runs of rows, accept one changed row
      between two anchors, then pair unique `id`s, then unique tag and text
      digests, then accept a scored guess above the minimum and with the
      lead.
- [ ] Give each earlier element one result: present, present with a changed
      row, moved, matched with its score, changed, or missing. Serve each
      later element at most once.
- [ ] Add a test corpus of map pairs with their expected results: an
      inserted row, swapped sibling text, a class change, a moved element, a
      removed owner, and repeated slot placements.

## Milestone 10: Host transport for the viewer's own reads

Depends on: 2

Route the viewer's own reads through the host transport of decision 6, and
let Mokly Cloud's app read private files through it.

- [ ] Add the optional transport to `MoklyViewerProps` in
      `packages/viewer/src/host/types.ts`.
- [ ] Route the comparison documents and the previous versions through it,
      in `packages/viewer/src/previews/presentation.ts` and the fetch of
      `packages/viewer/src/viewer/environment.ts`, and keep every response
      check.
- [ ] Implement the transport in Mokly Cloud's app for a private catalogue,
      with the renewal after a 401 of
      `packages/app/src/viewer/catalogue-source.web.ts`, and pass it from
      `packages/app/src/viewer/published.web.tsx`.
- [ ] Add viewer tests for the transport and app tests for the renewal.

## Milestone 11: Private comparisons in Mokly Cloud's app

Tags: ui

Depends on: 1, 10

Show private comparisons and previous versions as the mockups draw them.

- [ ] Remove the private comparison overlay and its `comparison` error
      handler from `packages/app/src/viewer/published.web.tsx`.
- [ ] Move the step at `packages/app/src/_tests_/viewer/access.spec.ts:198-233`
      to a private comparison that loads through the transport.
- [ ] Delete `plans/follow-ups/private-comparison-overlay-blocks-current.md`,
      and name it in the commit message.
- [ ] Smoke-test a private comparison and a private previous version in the
      local cloud stack of `npm run dev:cloud`.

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
