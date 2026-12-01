# Element inspection

Status: Active. On branch `calummoore/json-data-views-mm0d`, no pull request yet. The pull request that completes the work deletes this plan, as the `plans` skill says. Cal answered decisions 2, 4, and 5 on 2026-12-01. Decisions 3 and 6 wait for Cal.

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
  selection on the canvas, the element events, the element pick, element
  markers, element highlight, and scroll to an element.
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

Changed on 2026-12-01. Cal asked: "could we do some kind of best matching?"
Options G and H add best matching. A third options check added I and J, and it
moved the recommendation from G to I. Decision 5 chose element markers in this
change, so this answer is part of this change.

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-instances.md:53-112`, `docs/protocol/mokly-comparison-region-pairing.md:28-40`, `docs/protocol/cloud/screen-comments.md:12-44`.
- **Background:**
  - An instance key survives prop, style, order, and layout edits (`docs/protocol/mokly-instances.md:53-87`). A comment on an instance can follow later builds.
  - An element number changes when an element is added or removed earlier in the page.
  - Mokly Cloud shows each publication from a separate origin, so it cannot read the page. It learns about elements only from the maps and the frame probe.
  - Mokly Cloud keeps the files of every ready publication until its project is deleted (`docs/protocol/cloud/retention.md:11-19`), so the map of a comment's build stays readable.
  - Item 2 of workspace W-297 asks what a comment attaches to. Cal asked there for comments on any element, with a point as the fallback.
  - Instance resolution allows no guess (`docs/protocol/mokly-instances.md:108-112`). Region pairing pairs by a unique identity first, such as a unique `id`. It then accepts a scored guess only at 0.45 or more with a lead of 0.15 (`docs/protocol/mokly-comparison-region-pairing.md:28-40`).
  - In the example catalogue, 70% of the elements have no text of their own, and 28% have a unique `id` or a unique tag and text inside their owner.
- **Problem:** No rule says how a host finds the same element in a later build, how sure the match is, or when the element is gone.
- **Impact if no action:** Element markers cannot keep a reference across builds, and Milestone 3 cannot fix the map fields.
- **Root question:** How does a host find the same element in a later build, say how sure the match is, or learn that the element is gone, without reading the page?
- **Options:**
  - **A.** A reference holds the view, its document key, and the element number. It resolves only on the same document. A host that needs a lasting anchor uses the owning instance. A style or text edit changes the document key, so it detaches every reference of the view. Effort: Small.
  - **B.** The core gives each element a key. The key is a digest of the element's owner scope and its tag path inside that scope. The owner scope is the owning instance or the entry, with the receiving slot. The tag path counts only the scope's own elements, by tag name and position among siblings with the same tag. The viewer exports `resolveElement`, which returns present, changed, or missing. It compares the key and a fingerprint of the tag, the `id`, and the `class`. An insert before the element among siblings with the same tag and class, such as list rows, moves the reference to a neighbour, and it still resolves present. Effort: Medium.
  - **C.** The map gives each element its parent, tag, `id`, and `class`, but no key. The viewer exports a pure `resolveElement` that matches a stored element description against a new map with the same rules as B. A server cannot compare references without the viewer. Effort: Medium.
  - **D.** Only an element that the author names gets a lasting key, through its `id` or a reserved `mokly-element` attribute. Every other element gets A. Authors must name each element that reviewers may comment on. Effort: Medium.
  - **E.** The core writes one structure digest into each map, over the rows without their source locations. A reference holds the element number and this digest. It resolves present only in a later map of the same view with the same digest, and missing otherwise. It survives style, text, and source-line edits, and it never names a different element. An element added or removed anywhere in the view detaches every element reference of the view. Effort: Small.
  - **F.** The core writes a structure digest for each owner region of a view: the tag, `id`, `class`, and parent of the region's own elements, with each nested region as one placeholder. A reference holds the region's owner, the element's position in the region, and the digest. The owner is the entry, an instance key, or a slot key. The reference resolves present when a later view has the same owner with the same digest. It resolves changed when the owner exists with another digest, so the host can fall back to the owning instance. Otherwise it resolves missing. It survives every edit outside the element's own region and never names a different element. An element added or removed in the same region, such as a new list row, detaches every reference of that region. Effort: Medium.
  - **G.** Best matching from a stored description. The map also gives each element a short fingerprint of its text and the region digests of F. A reference holds the owner, the tag, the `id`, the classes, the tag path, the position, the text fingerprint, and the region digest. `resolveElement` returns present on F's exact match. Otherwise it scores each element of the same owner and tag, and it returns matched for the best one above a threshold with a lead, or changed, or missing. F's digest holds no text, so two siblings with the same markup that swap their text resolve present on the wrong sibling. One insert or class change in the region turns each reference of the region into a guess, also a unique `id` match. The reference holds raw classes and a tag path, so it can pass the 1,024-character limit of the comments draft. Effort: Large.
  - **H.** G without the text fingerprint. The maps stay smaller, but siblings that share a tag and classes tie more often and resolve changed. If position breaks the tie, H names the neighbour after an insert, which is B's failure shown as a guess. Effort: Large.
  - **I.** Align the map of the reference's build with the later map. The reference keeps A's small fields. Regions pair by owner key and placement. Unchanged runs of rows anchor first and resolve present. A single changed row between two anchors resolves present and says that it changed. A unique `id`, then a unique tag and text digest, resolve moved. Then a score with a minimum and a lead resolves matched, which the host shows as a guess. Each later element serves at most one earlier element. Otherwise the result is changed, or missing when the owner is gone. One implementation lives in a `mokly-*` crate, and a host runs it where it can read both maps, such as Mokly Cloud's server. The viewer draws markers on the element numbers that the host passes. A host without the earlier map cannot carry a reference forward. W-297 adds the server step. Each map gains a 32-bit digest of each element's own text: the example's maps grow from 1.23 MB to 1.50 MB with gzip. Effort: Large.
  - **J.** Unique identity only, with no score. The reference holds F's fields, the digests of the element's `id` and own text, and whether each was unique in its owner. It resolves present on F's exact match. Otherwise an element of the same owner with the same unique `id`, or the same unique tag and text digest, resolves moved. Otherwise it resolves changed or missing, as F does. It never chooses among similar elements, and a server compares digests, so a Rust check cannot disagree with the viewer. A text edit detaches the reference, and any change in the region detaches each element without a unique identity, which is 72% of the example's elements. Effort: Large.
- **Left out:** Anchoring by the element's text alone, because 70% of the elements have no text of their own. Anchoring by source location, carried across commits through the Git diff, because React renders have no element location. Matching inside the frame against the live page, because it needs a mounted frame for each view, and a server cannot check what an untrusted frame reports. The owning instance with a point inside its box, because it finds what now sits at the point, not the same element. W-297 keeps it as its point fallback. A match in the core at build time, because the core compares a build only with its merge base and never sees the build of a comment.
- **Wider fix:** None. This is a design question, not a class of defect.
- **Previous examples:** `resolveInstance` allows no guess (`docs/protocol/mokly-instances.md:108-112`). Region pairing uses unique identities and then a scored guess with a minimum and a lead (`docs/protocol/mokly-comparison-region-pairing.md:28-40`). Option I applies that pattern to map rows.
- **Related:** Decision 5 chose element markers, which keep references, so this answer is needed in this change. Decision 6 sets how the viewer loads a private catalogue's map. W-297 item 2: options B, F, G, H, I, and J make its exact-element option possible. The comments draft marks each thread of a materially changed view outdated (`docs/protocol/cloud/screen-comments.md:37-41`), so under that draft, matching decides only for views that a component edit affects without a material change. F to J pair regions by owner key and placement, because slot content that renders more than once has several regions with one key.
- **Recommendation:** I, after the third options check. The earlier recommendations were B, F, and G. I gives a certain answer for common edits, such as an inserted row or a class change elsewhere in the region, where G guesses or detaches. It follows the region pairing pattern, keeps a small reference, and has one implementation, so the viewer and the server cannot disagree. G stays the choice when a reference must resolve without its earlier build. J is the safer choice when a wrong guess is worse than a detached comment.
- **Action:** ask the user, because I adds guesses and a server step for the comments work, J refuses every guess, and G works without the earlier build. The options trade certainty against reach.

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

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design. The third options check found it, and a fourth options check widened it on 2026-12-01.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/viewer.md:29-50`, `docs/protocol/mokly-shell-fences.md:52-57`, `packages/viewer/src/catalogue/sources.ts:71-88`, `packages/app/src/viewer/catalogue-source.web.ts:146-167`.
- **Background:**
  - Mokly Cloud's app reads the index and each entry detail itself, with the catalogue cookie of a private catalogue, and passes them to the viewer as objects.
  - The catalogue cookie lives 300 seconds (`docs/protocol/cloud/catalogue-hosting.md:150-155`). The app renews it only when one of its own detail reads gets 401, and then it repeats the read once.
  - The viewer's own reads omit credentials, as the shell fences require for an embedded viewer, and its API has no transport for them. Today these reads are comparison documents and removed previews. For a private catalogue they answer 401.
  - The cloud docs say that private comparisons and previous versions wait for a viewer that documents a transport for every read that the package makes.
  - The plan loads element maps as such a read. Free projects are public. On the team plan, new projects are private by default (`docs/protocol/cloud/billing-plan-gates.md:18`).
- **Problem:** No rule says how the viewer loads the element map of a private catalogue.
- **Impact if no action:** Element selection, element details, and element markers fail on every private publication in Mokly Cloud, which includes most team-plan projects.
- **Root question:** How does the embedded viewer read the files that it needs from a private catalogue, when only the host holds the access and only the host can renew it?
- **Options:**
  - **A.** Change nothing. Element inspection works in Serve, in static builds, and for public catalogues in Mokly Cloud. Private catalogues show the unavailable state, as their comparisons do now. The comments work then gets no element pins on private projects, against the reason of decision 5. Effort: Small.
  - **B.** The viewer takes an optional host source for element maps, beside `detail`. Mokly Cloud's app loads each map with its catalogue cookie and passes it as an object. Its read renews after a 401 and repeats once, as its detail reads do. Private comparisons and previous versions stay unavailable. Effort: Medium.
  - **C.** The viewer takes one optional credentials choice for every file that it reads itself, and Mokly Cloud's app sets it to send the catalogue cookie. The viewer cannot ask the host to renew the cookie, so its reads fail 300 seconds after each renewal, until a detail read renews it. It changes the rule that an embedded viewer omits credentials, and it conflicts with the recommended option of `plans/follow-ups/viewer-credential-rule.md`. Effort: Large.
  - **D.** The viewer takes one optional host transport for every file that it reads itself: element maps, comparison documents, and previous versions. Mokly Cloud's app implements it with its catalogue cookie, and it renews after a 401 and repeats once. It works for any access, such as a token, and the package holds no credential itself. The web fonts of a private comparison still fail, because a document at the app origin loads its fonts without the cookie. Effort: Large.
  - **E.** Each view's map moves into the entry detail, which the host already loads. The detail needs version 5 and grows on every navigation. Released CLIs write detail version 4, so their publications stop loading in Mokly Cloud until they are built again. Effort: Large.
- **Left out:**
  - A Mokly Cloud patch of the package's fetch, or a service worker that adds the cookie: it changes every request of the app document, and no export promises that the package calls the global `fetch` when it reads.
  - Element maps inside the frame probe's messages: the map would cross the frame boundary from an untrusted page, against the reason of decision 1.
  - C with a host renewal callback, and a typed host source for each kind of read: D is better on every point, with one prop for every read and no credential in the package.
  - Not real choices: maps in the index, which loads before the first screen and would hold every map; an open address for the maps, which exposes private files; the frame adapter as the carrier, which is B behind the frame interface; a map route on the API origin, which is one way for a host to build B or D; and cookie-free access, which `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md` owns.
- **Wider fix:** D. It removes the class of reads that fail for private catalogues, which comparisons and previous versions already show, and it keeps working when the access is not a cookie. C is a direct fix, because it must know that the access is a valid cookie.
- **Previous examples:** Private comparisons and previous versions fail for the same reason (`docs/protocol/cloud/viewer.md:29-45`). The index and the details already go through the host for the same reason.
- **Related:** Decision 5 chose element markers, which load maps too. Under decision 3's option I, Mokly Cloud's server reads maps with its own access, but the viewer still needs them for selection and details. C and D apply option B of `plans/follow-ups/private-catalogues-lose-changes-and-blocked-cookie-access.md`, which Cal deferred on 2026-11-01. They make the overlay message of `plans/follow-ups/private-comparison-overlay-blocks-current.md` untrue. `plans/follow-ups/private-frames-break-after-cookie-expiry.md` has the same 300-second cause.
- **Recommendation:** D, after the fourth options check. The first recommendation was C. D keeps private maps, comparisons, and previous versions readable for the whole session, because the host renews its access, and the package holds no credential. Choose B when private comparisons should stay with their deferred follow-up.
- **Action:** ask the user, because B, C, and D add public viewer API that no requirement covers, and D also takes up a choice that Cal deferred on 2026-11-01.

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
  each extra attribute grows every map. Decision 3 adds the fields that its
  chosen option needs, such as region digests or a text fingerprint, which
  does not hold the text.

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
  element. It keeps the map per document key. It uses the fetch rules of
  comparison documents, and decision 6 sets how a private catalogue's map
  loads.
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
  fields of `InstanceRef`, the element number, and the fields that
  decision 3 adds.
- Hover and click events report the element under the pointer beside the
  instance. `startPick` takes an element target, and `onPickEnd` reports the
  picked element.
- A `ViewerMarker` can name an element. Hosts can highlight elements and
  scroll to an element, as they do for instances. The marker states and the
  refresh rules follow the marker contract.
- The docs milestone sets the exact types.
- Mokly Cloud's app passes no inspection feature to the viewer today
  (`packages/app/src/viewer/published.web.tsx:140-150`). Decision 6 sets
  what the app passes so that private catalogues load their maps.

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

Draw element selection in the design catalogue, in both viewports, with the
second click that decision 2 chose. The page `design/canvas/inspect` already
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
      pick, element markers, element highlight, scroll to an element, and
      the element reference under decision 3. Link it from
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
      `docs/ops/mokly-release-cutover.md`. Update the private artifact
      limit of `docs/protocol/cloud/viewer.md` under decision 6.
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
      structure digest for E, the region digests for F, the region digests
      and text fingerprints for G, or the text digests for I and J.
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
- [ ] Add `ElementRef`, the element hover and click events, and the element
      pick to `packages/viewer/src/host/types.ts` and the host bridge.
- [ ] Add element markers, element highlight, and scroll to an element,
      beside their instance forms in `packages/viewer/src/shell/frame_markers.ts`
      and `packages/viewer/src/shell/frame_inspection_controller.ts`.
- [ ] Add the resolver that decision 3 chooses: `resolveElement` in the
      viewer for B, C, E, F, G, H, or J, or the map alignment in a
      `mokly-*` crate for I.
- [ ] Add the private catalogue access that decision 6 chooses, and pass it
      from Mokly Cloud's app in `packages/app/src/viewer/published.web.tsx`.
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
