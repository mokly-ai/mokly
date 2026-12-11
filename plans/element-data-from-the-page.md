# Element data from the page

Status: Active. On branch `calummoore/pr-add-new-index-export-json-files-fi1o`,
no pull request yet. The pull request that completes the work deletes this
plan, as the `plans` skill says.

Since Mokly 0.28.0 the build writes one element map,
`mokly-viewer/elements/{documentKey}.json`, for each screen, component and
variant view. The viewer reads a map for element inspection, and an element
reference names an element by its map number. A Conductive build of
2026-12-11 wrote 7,068 maps, 124 MB, of which 2,643 files and 54 MB were
unique. Each map repeats data that the page already holds, and the shared
numbering needs the map, the runtime check, and a server that parses the
stored HTML.

This change removes the element maps. The frame reports the element layers
of its live page, and the viewer reads them as it reads instance boundaries.
A host keeps an element by a description, not by a number, and the viewer
finds the described element in the live layers. The change does not add
element comments to Mokly Cloud, which has none yet.

## Decisions

### 1. Where element data comes from

Chosen: **D**, on 2026-12-11, by Cal. The frame reports the element layers:
each element's tag, `id`, `class`, owner region, and parent. A host keeps an
element by a description. The viewer matches the description against the
layers and asks the frame for the element's position.

- Reason: it removes the most parts. Without shared numbers, the export needs
  no maps, the frame needs no runtime check, and no server parses pages.
  Comments are not built yet, so nothing depends on numbers.
- Rejected: **A**, each map in its page's head, because the 124 MB moves into
  the pages. **B**, the viewer downloads and parses the stored page and keeps
  the numbers and the runtime check, because it keeps the shared numbering.
  **C**, frame reports with shared numbers, because live numbers can differ
  from the stored page with no warning.
- Left out: keep the files, which fails the goal. One file for each family,
  which keeps the files. Maps that only Mokly Cloud derives, because Serve and
  other hosts get nothing. A JSON page tree, which Cal rejected on
  2026-11-30. An id attribute on each element, because it adds bytes to every
  page, and the frame's node binding gives the same identity in a session.
- Cost: a frame may now send element strings to the viewer. The trust rule of
  the frame probe wire changes. The server cannot resolve a description
  without a browser. `ElementRef` changes shape.
- This reverses decision 1 of the element inspection plan, chosen on
  2026-11-30, and the trust rule "no tag, text, attribute, or selector leaves
  the frame".

### 2. Where element matching runs

Chosen: **C**, on 2026-12-11, by Cal. The viewer matches a stored
description against the live layers, in TypeScript.

- Reason: with decision 1 D, a host stores a description, and the viewer
  already has the live layers.
- Rejected: **A**, the Rust crate `mokly-element-match` on the server, because
  it needs shared numbers. **B**, that crate compiled to WebAssembly, because
  it needs shared numbers and adds a build target.
- Left out: matching inside the frame, because the probe has a size budget
  and runs beside page scripts.
- This reverses decision 3 of the element inspection plan, chosen on
  2026-12-01. The crate `mokly-element-match` has no consumer after this
  change, and this change deletes it.

### 3. Source lines of HTML elements without maps

Chosen: **A**, on 2026-12-11, by Cal, who said that he is not sure that the
line feature is useful. Inspect drops the element's own line, so an HTML
element shows the same source as a React element.

- Reason: the own line serves only elements that an HTML file wrote, and only
  the example catalogue has such files. Each other option adds data to the
  page or the family file for it.
- Rejected: **B**, **C**, and **D**, for the costs that each one gives below.
- The fields below are the item as Cal answered it. Its recommendation was C.

- **Severity:** Low. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-component-inspector-design.md:196`.
- **Background:** Inspect shows an element's own source line, such as its
  line in an HTML template. Only the build knows it, and only for elements
  that an HTML screen or an HTML component template wrote. React elements
  have none, and Inspect shows the line where their component is used.
- **Problem:** Without maps, the HTML source lines need another place.
- **Impact if no action:** HTML catalogues lose the element line in Inspect.
- **Root question:** How does Inspect show the authored line of an element
  that an HTML screen or HTML component wrote, with no per-view element files?
- **Options:**
  - **A.** Drop the element's own line. An HTML element then shows the line
    where its holding component is used, as a React element does. Saved views
    get no such line today (see Related), so an HTML element inside a
    component would show no source. Effort: Medium.
  - **B.** Write a line table into the page head, in element order. The frame
    binds it to its nodes at its first layer report. Serve without a host
    origin sends documents as rendered, so composition must write the table
    and the comparison must ignore it. Page scripts run before the first
    report, so a script that adds or moves an element shifts every later
    line. Effort: Large.
  - **C.** Write an attribute with the path, line, and column on each element
    that an HTML file wrote. The comparison drops it, as it drops
    `data-mokly-link`. The core removes a copy that consumer output writes.
    The frame reports it for the selected element, and the viewer checks the
    path against the path rule before it shows it. Page scripts can read it.
    Effort: Medium.
  - **D.** Write one line list for each region of each view into the family
    file. The viewer counts the selected element's place in its region and
    reads the line. No byte enters the page, and a script cannot forge the
    line. A script that changes a region before the first report gives wrong
    lines, each navigation loads larger family files, and the family file
    format changes. Effort: Large.
- **Left out:**
  - Change nothing, because A gives the same result and also corrects the
    pages.
  - A source file for each HTML view, because it brings back element files.
  - One line table for each HTML file, because `mokly-if`, `mokly-viewport`,
    and props change which template elements render.
  - Lines only in Serve, because the static build and Mokly Cloud show the
    same Inspect.
  - C's attribute added only at publication, because Serve's own shell would
    get no line.
  - The viewer fetches the authored file, because no host serves it.
  - A comment beside each element, because it parts from its element when a
    script moves the element. C is as good or better on every point.
- **Related:** the follow-up item
  `plans/follow-ups/saved-views-lose-component-use-line.md`. Since entry
  detail 5, saved views show no "used at" line, which option A depends on.
- **Recommendation:** C. It is the only option that keeps the right line after
  page scripts change the page, and it costs less than B and D. The options
  check of 2026-12-11 added D, corrected the costs, and kept C. Its report is
  `.context/element-data-from-the-page/options-check-decision-3.md`.

### Design calls

- 2026-12-11, my call: the frame gives each element a session id when it
  first reports it, and binds the id to the node. A moved element keeps its
  id, and a new element gets a new id. Ids are never reused in a session.
  This closes the sibling swap problem of
  `plans/follow-ups/frame-tag-checksum-misses-sibling-swaps.md`, whose options
  all assume shared numbers.
- 2026-12-11, my call: the layer list uses the list parts of wire version 6
  for pages whose list passes the message cap.
- 2026-12-11, my call: a description holds the owner instance key, the
  element's child-index path inside its owner region, its tag, `id`, `class`,
  a digest of its own text, and its position relative to the owner's box.
  Each match reports whether it is exact or a guess.
- 2026-12-11, my call: under decision 3 C, the core removes a copy of the
  source attribute that consumer output writes, and reports no error,
  because a new build error needs Cal.
- 2026-12-11, my call: no converter keeps reading the maps of 0.28.0
  publications. The project is not in production, and a rebuild restores
  element inspection.
- 2026-12-11, docs implementor call: the frame tells the viewer of a layer
  change with a new `layers` event, not with the `geometry` event. A
  `geometry` event comes after each scroll and resize, so the viewer would
  list the layers again with no change. The `layers` event coalesces as
  `geometry` does.
- 2026-12-11, docs implementor call: the layer list also gives the place of
  each region that holds no element, as the map did, so that its Layers row
  stands at its place on the page.
- 2026-12-11, docs implementor call: a list holds at most 1,000,000 elements,
  the map limit, and a larger list rejects with `limit`. The frame cuts a tag,
  an `id`, or a `class` to its first 1,024 code points. A cut keeps the list
  whole, and the viewer then shows and matches the cut value.
- 2026-12-11, docs implementor call: each layer is an array on the wire, and
  an object in the adapter interface, because a list of many elements then
  needs the fewest bytes.
- 2026-12-11, docs implementor call: the description keeps the name
  `ElementRef`, so the viewer API changes only its fields. The owner names the
  region's kind, key, and copy, so that a description names one copy of an
  instance that renders in several places.
- 2026-12-11, docs implementor call: an element marker's state carries
  `match: "exact" | "guess"`. A highlight and a scroll use the same match.
- 2026-12-11, docs implementor call: the render store entry takes format 3,
  because its records no longer hold an element map.
- 2026-12-11, docs implementor call: the layers hold the light tree only. The
  content of a shadow root is not a layer, as the map left out the content of
  a declarative shadow root.
- 2026-12-11, non-ui implementor call: the converter of Milestone 2 keeps one
  set of element requests, element methods, and pointer event fields in
  version 7. A frame reads their element numbers as session ids after a layer
  list, and as map numbers after an element check. A frame starts with map
  numbers, so hover and click carry no `element` until a host lists the layers
  or passes a check. Reason: the old and the new methods share their names
  and their wire messages, and a session id in an event before the viewer's
  check would name a wrong element in the viewer of Milestone 2. Milestone 3
  removes the map numbers, and events then carry session ids from the start.
- 2026-12-11, non-ui implementor call: until Milestone 3, the version 7
  validators accept element numbers from 0 to 2^53 − 1 in requests, element
  boundaries, and hover and click. Reason: the map numbers of the converter
  start at 0, and a validator cannot tell which numbering a frame uses. The
  layer list itself accepts session ids from 1 only.
- 2026-12-11, non-ui implementor call: a version 6 session has no element
  methods now, as the earlier probes page states, and only version 7 keeps
  the converter. Reason: the brief can be read either way, and the design
  call above keeps no converter for the maps of 0.28.0 publications.
- 2026-12-11, non-ui implementor call: the frame raises `layers` for each
  change of the tree or of a text outside the head, and for each new `id` or
  `class` value of an element in `body`. It does not compare the layers.
  Reason: a comparison needs the last list in the frame. A change that keeps
  the layers sends one extra event, and the host lists again.
- 2026-12-11, non-ui implementor call: `places` come in the order of their
  region ids, and a request finds an element by its id while the element is
  in the light tree under `body`, also when it has no layer, such as after a
  script moved it into a `template`. Reason: the spec gives no order, and its
  rule for a missing element names only the light tree under `body`.
- 2026-12-11, non-ui implementor call: the Key Code of the adapters moved
  from `packages/frame/README.md` to `packages/frame/src/adapters/README.md`,
  as the probe has its own README. Reason: the package README passed 300
  lines.
- 2026-12-11, non-ui implementor call: the cloud contract fixtures keep their
  frozen viewer client, so they keep its version 5 probe. Reason: their README
  asks for a client refresh only when the CLI refuses the client or its file
  set changes, and neither holds. `cargo xtask mokly-fixtures` wrote equal
  bytes, and its check passed.
- 2026-12-11, non-ui implementor call: the viewer builds one table from each
  list of a frame's layers. A layer's position in tree order indexes its
  typed arrays, and a session id names the element everywhere else: in
  events, requests, the canvas selection, a Layers row id, and a host's
  reference. Reason: the Layers links and the copy rules walk the page in one
  pass, and positions move when a list changes.
- 2026-12-11, non-ui implementor call: the viewer checks every list against
  the wire rules that it reads, also from the same-origin adapter and a
  custom adapter, and a list that breaks one counts as a failed list. Reason:
  the layer reads say so, and only `postMessageAdapter` checked a list.
- 2026-12-11, non-ui implementor call: a list while the viewer holds layers
  keeps them until it settles, and only the first list and a list after a
  failed one show the pending state. At most one list runs, and `layers`
  events during it give one more list. Reason: the Layers head rule names
  only those two pending states, and a page that changes often would
  otherwise list without end.
- 2026-12-11, non-ui implementor call: after a failed list, the viewer lists
  again at the next `layers` event and at the next read moment: the first
  show in Inspect, a host that starts to listen, an element pick, highlight,
  or scroll, and a new markers value. The geometry refresh of a marker or a
  highlight does not list again. Reason: a refresh comes after each scroll.
- 2026-12-11, non-ui implementor call: a click or a hover that names an
  element that the held layers lack selects nothing and gives a null
  `element`, and the viewer lists again. Reason: the layer reads say that
  the viewer lists again, not that the click waits.
- 2026-12-11, non-ui implementor call: an element pick lists only the frames
  whose layers the viewer does not hold, and a pick without an eligible frame
  rejects with `unavailable`. One rule decides whether an element or an
  instance request error ends a pick. Reason: the `layers` events keep held
  layers current, and without the runtime check no `invalid-boundary`
  comes from a map mismatch.
- 2026-12-11, non-ui implementor call: an element highlight ends when a later
  list fails or no longer holds a highlighted element. Reason: element
  highlights follow the lifecycle of their instance form.
- 2026-12-11, non-ui implementor call: each list that settles with layers
  measures the element markers and highlights of its frame again. Reason: a
  new list can hold an element that a marker names, and a list after a
  `hover` or `click` comes with no `geometry` event.
- 2026-12-11, non-ui implementor call: until Milestone 4, `ElementRef`
  keeps its document key, and its `element` is the session id. A control
  render preview lists its layers for the Layers tree and Selection, but
  gives and takes no element reference. Reason: the reference still names a
  saved view's document.
- 2026-12-11, non-ui implementor call: the layers carry no source line, so
  Selection loses an element's own line in this milestone, and
  `selected_element.ts` no longer reads one. Milestone 7 removes the unused
  `element` source kind from `@mokly/ui` and its README. The status line of
  the inspector design no longer names the own line. Reason: decision 3 A,
  and the maps were the only source of the line.
- 2026-12-11, non-ui implementor call: the version 7 validators accept
  session ids from 1 only, in requests, element boundaries, and hover and
  click. Reason: without map numbers no element number is 0.
- 2026-12-11, non-ui implementor call: in `postMessageAdapter`, an
  `invalid-boundary` reply to any request that checks the usage and the
  markers, an element request included, ends the tracked element pick.
  Reason: without the runtime check that error comes only from the marker
  check, which ends the frame's pick.
- 2026-12-11, non-ui implementor call: the probe budget stays 21,760 bytes,
  though the built probe now takes 20,230 bytes. Reason: the budget rule
  raises the budget for a change that needs room, and it does not lower it.
- 2026-12-11, non-ui implementor call: the matcher gives a candidate 2
  points for an equal `id`, 2 for an equal `class`, and 5 for an equal text
  digest, where null equals null. A path gives 2 points less one for each
  index that differs, an index that one path lacks included. A place gives 2
  points within 4 pixels of the stored one on both axes, and 1 within 32. A
  guess needs 7 points and a lead of 2. Reason: own text tells siblings apart
  best, so it outweighs the path and the place together, and an item that
  moved keeps its match over the item that took its place. The minimum is
  more than the points of an equal place and an equal null `id`, so a removed
  element does not pass to a sibling with another `class` and text. A lead of
  2 is the smallest that one place point cannot give.
- 2026-12-11, non-ui implementor call: a guess measures places only when
  they can change its result: the candidates within the lead and the place
  points of the best score, and the owner's top elements. A guess that would
  measure more than 64 elements scores no places. Reason: one small request,
  as the frame's cap of 1,024 ids also holds the markers and highlights.
- 2026-12-11, non-ui implementor call: an exact match needs the element at
  the path to have the description's owner region. Reason: a path counts the
  children of every owner, so the element at a path can be slot content of
  another region with equal details. The references page says only that the
  path ends on an element.
- 2026-12-11, non-ui implementor call: a hover or a click that names an
  element reaches the host after one measurement of the element and its
  owner's top elements, and the host's events keep the order of the frame's
  events. The layer fields come from the layers of the event's moment. A
  measurement that fails, or that would name more than 1,024 elements, gives
  a null position. Only a listener or an element pick makes a description,
  and a click ends the pick at its delivery while the same pick is active.
  Reason: the position needs the measurement, and a later event must not
  pass an earlier one.
- 2026-12-11, non-ui implementor call, which replaces the call above that an
  element highlight ends when a later list no longer holds its element: an
  element highlight matches its descriptions again after each list of its
  frames. It follows the new match, and it clears when a description matches
  no element. An element marker matches again at each read of its frame's
  element geometry. Reason: the references page says that the viewer matches
  again after each list.
- 2026-12-11, non-ui implementor call, which replaces the call above that a
  control render preview gives and takes no element reference: a control
  render preview gives and takes descriptions, as it gives and takes instance
  references. Reason: a description names no document.
- 2026-12-11, non-ui implementor call: a description whose owner, path, or
  position does not have its shape, such as a reference of an earlier
  release, matches no element. Reason: a host passes back what it stored, and
  the upgrade guide says that such a reference matches no element.
- 2026-12-11, non-ui implementor call: a stored document of the render store
  holds five lengths after its magic, without the map length, and takes the
  magic `MKDOC003`. Reason: entry format 3 changes the layout of the document
  record, and a magic names one layout.
- 2026-12-11, non-ui implementor call: the comparison identity of a document
  takes the domain tag `mokly-comparison-document-v3`, because its preimage no
  longer holds the map length. Reason: a tag names one preimage layout.
- 2026-12-11, non-ui implementor call: the core keeps two parts that the
  element map change added: the repository path in each entry source key, and
  the start tag location of each element with the separate location of a link
  control. Reason: the warnings and errors of a render cite these locations,
  so a moved file must change the keys of the documents that it renders.
- 2026-12-11, non-ui implementor call: the status line of
  `docs/protocol/mokly-component-control-requests.md` names the composed tree
  that a preview keeps outside the budget, not map bytes. Reason: no map bytes
  remain, and the preview store item still covers the tree and names that
  status line in its done-when field.
- 2026-12-11, ui implementor call: the Invoice state of
  `design/canvas/elements/outside` stays, and its pay button now shows
  Invoice's source file without a line, as Welcome's heading shows Welcome's
  file. Reason: the state still shows a screen without components, whose
  Layers tree lists element rows alone and whose chip names the screen.
- 2026-12-11, ui implementor call: the design mockups name the frame's element
  layers, not element maps or the runtime check, in their comments. Reason:
  Milestone 5 removed the maps, and the comments then described a removed
  source.
- 2026-12-11, non-ui implementor call, for finding 2 of review round 1: a
  same-origin mount gives one id counter to the element state of each
  document that it accepts. Only the first runtime of a later document starts
  with a `layers` event, and a runtime that a usage update starts sends none.
  Reason: at a usage update the document and its ids stay, and the viewer
  lists its layers again for the new usage.
- 2026-12-11, non-ui implementor call, for finding 6 of review round 1:
  `highlightElements` and `scrollToElement` wait at most 5 seconds for the
  next list of a frame that answered `missing-instance`, and then reject with
  `missing-instance`. The new match of a shown highlight, its match after a
  usage update, and the geometry reads of markers and highlights wait with no
  limit. Reason: the host waits for its call, a later list or call ends the
  other waits, and 5 seconds is the time that a mount gives a load.
- 2026-12-11, non-ui implementor call, for finding 6 of review round 1: a
  stale match whose frame's latest list failed rejects with `unavailable` at
  once, and starts no other list. Reason: a list that fails ends the
  highlight, and another list would fail until the frame's next `layers`
  event.
- 2026-12-11, non-ui implementor call, for finding 6 of review round 1: a
  geometry read that the frame answers with `missing-instance` keeps the
  frame's last boxes and stays pending until the frame's next list, whose
  refresh reads again. The wait for a next list ends at any change of the
  frame's element state, a list that fails or a reset included, and when its
  work stops being current, which the viewer checks at each change of a
  frame's state. Reason: a marker then keeps its place and reports no error,
  and the read starts no list of its own.
- 2026-12-11, non-ui implementor call, for findings 8 and 12 of review round
  2: one publication step in `frame_element_inspection.ts` publishes each
  element highlight: a host's call, the new match after a list, and the
  restore after new usage. It matches again, alone, each frame whose list
  changed or reset since its match, keeps the match of each other frame, and
  publishes in the same task as its last check. A host's call runs it again
  after the frames turn their highlight modes off. Reason: the references
  page needs the latest list of each frame when the viewer uses a match, and
  a frame can list again while the mode requests wait.
- 2026-12-11, non-ui implementor call, for finding 12 of review round 2: a
  frame that keeps its match keeps its shared element measurements. Only the
  frames that matched again empty their measurements and read them again,
  and a new match keeps the bridge's geometry ownership of the same frames.
  Reason: a marker of a kept frame then keeps its boxes, and a list of one
  frame starts no read of another.
- 2026-12-11, non-ui implementor call, for finding 8 of review round 2: the
  highlight layer also matches again at each new presentation whose frames a
  later list already replaced, not only at a new list. Reason: a
  presentation that replaces one whose layer already saw the latest list
  would wait for another list. The last check of the publication step covers
  each such case that a test can build, so this is a second guard.
- 2026-12-11, non-ui implementor call, for finding 8 of review round 2: a
  host's call whose highlight showed resolves, also when a later call makes
  its work obsolete before the call returns. Reason: the call changed the
  presentation, as it did before the step.
- 2026-12-11, non-ui implementor call, for finding 10 of review round 2: the
  marker check and the layer walk read the content of a `template`, and of
  each template inside it, only for the regions whose markers the document's
  tree lacks. Such a region gets an empty range before its template. The
  check walks the comments of the tree first, and its elements too only when
  a region lacks its markers. The layer walk reads the content of its
  templates only then too. Reason: a copy that a script stamps from a
  template then holds its regions, a range inside the content would make the
  hit test of a keyboard click throw, and a page without such regions reads
  no template content, as before.
- 2026-12-11, non-ui implementor call, for finding 11 of review round 2:
  `sendList` sizes each entry of a list reply once, in the UTF-8 bytes of its
  JSON. It sends one message when the exact size without `more` fits the
  cap, and else packs the parts by the entry sizes, with a separator only
  between two entries of one array. `utf8Length` keeps one `TextEncoder`.
  The probe budget stays 21,760 bytes, and the built probe takes 21,254
  bytes. Reason: no list reaches one encoding of the whole list, and a reply
  that fits only without `more` stays one message.
- 2026-12-11, non-ui implementor call, for finding 14 of review round 2: the
  list parts rules of version 6 say that the parts of one list come from one
  state of the document, and the version 7 page drops its own copy of that
  sentence. Reason: the rule then fits a layer list, and it has one home.

Contract owners:

- [Frame elements](../docs/protocol/mokly-frame-elements.md).
- [Element references](../docs/protocol/mokly-element-references.md).
- [Element selection](../docs/protocol/mokly-viewer-element-selection.md).
- [Frame probe wire](../docs/protocol/mokly-frame-probe-wire.md).

Replaced ways:

- Element map files → element layers that the frame reports. Consumers: the
  viewer map fetch and readers under `packages/viewer/src/catalogue/`, the
  model types in `packages/model/src`, the Layers and Selection code under
  `packages/viewer/src/shell`, the core writers and routes in
  `crates/mokly-html`, `crates/mokly-graph`, `crates/mokly-server`,
  `crates/mokly-static`, and `crates/mokly-cli`, and the cloud contract
  fixtures. Moved in Milestones 3 and 4. Deleted in Milestone 5.
- Runtime check (`checkElements`) → session ids bound to nodes. Consumers:
  the probe and both adapters under `packages/frame/src`, and the viewer.
  Moved in Milestone 2 and 3. Deleted in Milestone 3.
- `ElementRef` with a document key and a number → element description.
  Consumers: the viewer host API, markers, highlights, scroll, and element
  events. Moved in Milestone 4. Deleted in Milestone 4.
- `mokly-element-match` → the viewer matcher. Deleted in Milestone 5.

## Milestone 1: Documentation and protocol

Depends on: none

The protocol docs state the new requirements, with status lines that link
the milestones that build them.

- [x] Rewrite `docs/protocol/mokly-frame-elements.md` for element layers,
      session ids, and the changed trust rule.
- [x] Add wire version 7 to the frame probe wire pages and to
      `docs/protocol/mokly-format-versions.md`. Remove "Element map 1".
- [x] Rewrite `docs/protocol/mokly-element-references.md` for descriptions
      and viewer matching.
- [x] Update `docs/protocol/mokly-viewer-element-selection.md`,
      `mokly-viewer-layers.md`, `mokly-viewer-element-host-features.md`,
      `mokly-viewer-markers.md`, and `mokly-component-inspector-design.md`.
- [x] Delete `mokly-element-map.md`, `mokly-element-map-routes.md`,
      `mokly-element-map-validity.md`, and `mokly-element-map-checksum.md`.
      Move the rules that stay, such as the text digest, to the frame
      elements page.
- [x] Update `docs/protocol/mokly-export.md`, the cloud pages that name
      `elements/`, and every other doc and README that names element maps.

## Milestone 2: Frame element layers

Depends on: 1

- [x] Add the wire version 7 layer list and session ids to the probe and to
      both adapters, with tests.
- [x] Keep the map-based element methods and the runtime check working as a
      converter for one milestone, so that the viewer keeps working until
      Milestone 3 moves it. Version 7 sessions offer both sets of methods.
- [x] Keep the probe within its budget, under the probe budget rule, and
      regenerate the cloud contract fixtures. The budget is now 21,760 bytes.
      The fixtures hold a frozen viewer client, so they did not change.

## Milestone 3: Viewer reads layers from the frame

Depends on: 2

- [x] Build Layers, Selection, and element events from the frame's layers.
- [x] Remove the map fetch, readers, validation, and routes from the viewer
      and the model package.
- [x] Delete the converter of Milestone 2: the map-based element methods,
      the runtime check, and their wire messages in version 7.
- [x] Rewrite the passages of `packages/viewer/src/shell/README.md` that
      describe the map code.

## Milestone 4: Element descriptions

Depends on: 3

- [x] Replace `ElementRef` with a description, and add the matcher.
- [x] Move markers, highlights, scroll, and element events to descriptions.

The searches and the mutation runs of this milestone are under
`.context/m4-descriptions/`.

## Milestone 5: Core stops writing maps

Depends on: 3

- [x] Remove the map writers, routes, and render records from the core
      crates and the CLI.
- [x] Delete `crates/mokly-element-match`.
- [x] Regenerate the cloud contract fixtures with
      `cargo xtask mokly-fixtures`. The inventories lose their element maps,
      and the deployment ids change with them.

The searches, the test runs, and the mutation runs of this milestone are
under `.context/m5-core/`.

## Milestone 6: Mockups without element lines

Tags: mockup

Depends on: 1

Decision 3 A drops the element's own source line. The design mockups that
show an HTML template line change to the source of an element without its
own line.

- [x] Update the Inspect Selection mockups under `docs/design/specs/canvas/`
      that show an element's template line, such as the Invoice element.
- [x] Update `docs/protocol/mokly-shell-design-catalogue.md`, which says that
      an Invoice element shows its own template line.
- [x] Run the design mockup check that `docs/design/README.md` gives.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.

## Milestone 7: Drop element lines in Inspect

Tags: ui

Depends on: 3, 6

- [x] Remove the element source kind from the Selection section in
      `packages/ui/src/inspect-selection/` and from
      `packages/viewer/src/shell/selected_element.ts`, with their tests.
- [x] Update `packages/ui/README.md` and the viewer README for the change.

## Milestone 8: Follow-up items

Depends on: 5

- [x] Update or delete each follow-up item under `plans/follow-ups/` that
      names element maps, the runtime check, or `ElementRef`.

The classification, the item check report, and the searches of this
milestone are under `.context/m8-follow-ups/`.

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
- [ ] Open the pull request as the `finish-work` skill says. Its
      description gives the decisions and the design calls of this plan
      with their dates, a permalink to this plan, and the follow-up items
      that the change adds.
