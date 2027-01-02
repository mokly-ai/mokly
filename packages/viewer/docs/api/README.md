# API reference

This page belongs to the [`@mokly/viewer` README](../../README.md). It lists the props, the handle methods, and the package entry points.

## `<MoklyViewer>`

| Prop                                 | Purpose                                                                                                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index`                              | The catalogue index v11 as an object, or its absolute HTTP(S) URL                                                                                                           |
| `detail`                             | Function from a family's parent path, or a removed entry's path and snapshot id, to one entry detail v6, its URL, or a promise. Required for sources without `live`         |
| `baseUrl`                            | Required origin root for an object `index`; invalid for a URL `index`                                                                                                       |
| `live`                               | `ViewerLiveSource` for following Serve. Requires a URL `index` on the same origin and excludes `detail`                                                                     |
| `liveStart`                          | Optional `ViewerLiveStart` for starting Serve over a stored source when a reader edits props                                                                                |
| `sourceTag`                          | An opaque object to associate with this source's installed snapshot                                                                                                         |
| `onSourceChange`                     | Reports the installed catalogue snapshot or a source failure                                                                                                                |
| `frameAdapter`                       | Preview transport; defaults to `sameOriginAdapter()`                                                                                                                        |
| `transport`                          | Optional `ViewerTransport` for a publication or `ViewerLiveTransport` for a live source                                                                                     |
| `theme`                              | Interface appearance, independent of preview selection; defaults to `"auto"`                                                                                                |
| `defaultSelection`                   | Partial initial selection for uncontrolled mode                                                                                                                             |
| `selection`                          | Complete host-owned `ViewerSelection`                                                                                                                                       |
| `onSelectionChange`                  | Receives viewer selection proposals                                                                                                                                         |
| `slots`                              | Host content for `topBarStart`, `topBarCenter`, `topBarEnd`, `railStart`, `railEnd`, `changesStart`, `statusEnd`, `hostTabs`, `sidePanel`, `stageOverlay`, and `emptyState` |
| `panelTab`                           | Host-owned tab of the right panel: `"browse"`, `"inspect"`, or the `id` of a host tab                                                                                       |
| `onPanelTabChange`                   | Receives each tab of the right panel that the reader chooses, and without `panelTab` each change of the tab                                                                 |
| `markers`                            | Host-owned content anchored to component instances or elements                                                                                                              |
| `onMarkerChange`                     | Reports each marker as visible, hidden, or unavailable, and how an element marker matched                                                                                   |
| `remoteCursors`                      | The pointers of other readers, which the canvas draws on the frames that they name                                                                                          |
| `remoteSelections`                   | The canvas selections of other readers, which Inspect draws outside the reader's own                                                                                        |
| `readers`                            | The entries that other readers read, which the catalogue draws on each entry's row                                                                                          |
| `onStagePointer`                     | Reports the reader's pointer by its nearest frame, or `null` off the stage                                                                                                  |
| `onStageViewChange`                  | Reports the canvas zoom and centre, and whether the reader's own input moved them                                                                                           |
| `onStageSelectionChange`             | Reports the selected frame or instance on the canvas, or `null`                                                                                                             |
| `onScreenNavigate`                   | Reports committed navigation for host routing                                                                                                                               |
| `onInstanceHover`, `onInstanceClick` | Receive `InstanceEvent` for hover and click with an `element` field                                                                                                         |
| `onPickStart`, `onPickEnd`           | Report the lifecycle of an instance or element pick                                                                                                                         |
| `onSearchKey`                        | Takes ⌘K, Ctrl+K, and `/` in place of the catalogue's search, which then names no key                                                                                       |
| `onError`                            | Reports safe errors with code `catalogue`, `version`, `selection`, `frame`, `comparison`, or `markers`                                                                      |
| `ref`                                | Exposes the `MoklyViewerHandle` methods below                                                                                                                               |

The top bar places `topBarStart` after the Mokly mark, `topBarCenter` in the
middle of the bar, and `topBarEnd` at the end of the bar. `changesStart` adds
content to the Changes section of the right panel's Browse tab, which shows
only for an entry with something to compare or to name. `hostTabs` takes a list
of `{ id, label, icon, content, width, sheetHeight }` and adds each tab to the
right panel, after Browse and Inspect, in the list's order: its body
holds `content`, and while it is the current tab, the compact layout's dock
draws `icon` and `label`. Give each tab an `id` of its own. A tab whose `id`
is `"browse"`, `"inspect"` or an earlier tab's is left out, and
the viewer writes one console warning for each such `id`. Tabs that pass the
strip's width scroll sideways.
While a host tab is current, the floating panel uses that tab's optional
`width` in CSS pixels, minus `28px` below a viewport width of `73.75rem`.
The canvas keeps clear of the floating panel, which defaults to Inspect's
width, and the compact layout's sheet uses its own width. The optional
`sheetHeight`, `"compact"` or `"expanded"`, sets the height of the compact
layout's panel sheet while its tab is current: the sheet takes it when it
opens on the tab, when the tab becomes current in it, and at each change of the
value, and the reader's drag holds between these. Without it, the sheet opens
at its compact height. Pass `panelTab` with
`onPanelTabChange` to choose the shown tab, such as from a control of your
own. A value that names no tab of the panel shows Inspect, or Browse for an
entry without Inspect. The viewer can mount `content` again, for example after
a screen change, so keep the tab's state, such as a draft or the scroll
position of a list, in your own app.
`statusEnd` follows the shown entry's change status in the head that names
the entry: the section's head on a wide canvas, and the entry bar of the
compact layout.
`sidePanel` takes `{ content, width }`, and `stageOverlay` takes
`{ content, pointerEvents }`, where the host chooses `"none"` or `"auto"`.
`emptyState` replaces only the home body when no entry is selected.

Pass `hostKeys` to add `ViewerHostKey` commands to the key sheet. Set `frames`
on a command that may also run from a canvas frame. Pass
`singleKeyShortcuts` to give the switch a value and
`onSingleKeyShortcutsChange` to hear each change.
[Viewer host keys](../../../../docs/protocol/mokly-viewer-api-host-keys.md)

When the viewer unmounts, its stage callbacks clear the last active pointer,
view, and selection. [Viewer presence](../../../../docs/protocol/mokly-viewer-presence.md#end-of-reports)

### Types for element features

Import `ElementRef`, `ElementOwner`, `ElementMatch`, `InstanceEvent`,
`ViewerMarker`, `MarkerState`, `PickTarget`, and `PickEnd` as types from
`@mokly/viewer`. `ElementRef` describes one element of one view: the view's
scope, the element's owner region, its path in that region, its tag, its `id`
and `class`, and a digest of its own text. The viewer finds the described
element in the frame's live element layers, as an exact match or a guess, and
a visible or hidden element marker's `MarkerState` gives that `ElementMatch`
in `match`. The
[element references contract](../../../../docs/protocol/mokly-element-references.md#element-reference)
gives its fields and the
[match rules](../../../../docs/protocol/mokly-element-references.md#matching).

`InstanceEvent.element` is an `ElementRef | null`. A `ViewerMarker` takes
`{ id, instance, content }` or `{ id, element, content }`. `PickTarget` is
`"instance" | "element"`. A `PickEnd` with `reason: "selected"` carries
`instance: InstanceRef` or `element: ElementRef`, according to the pick target.
See the [viewer API types](../../../../docs/protocol/mokly-viewer-api.md).

### `ViewerTransport`

Import `ViewerRead` and `ViewerTransport` from `@mokly/viewer`. A transport
takes a `ViewerRead` and returns a `Promise<Response>`. Each read has a copy of
the requested `url`, an abort `signal`, and a `kind`. Comparison documents use
`"comparison"`. Previous-version
metadata and documents use `"previous-version"`.

A live source uses `ViewerLiveTransport` and `ViewerLiveRead`. It adds kinds
for the index, details, deployment file, descriptor, events, render, preview
expiry, stylesheets, and fonts. The [host transport rules](../../../../docs/protocol/mokly-shell-fences.md#host-transport)
list their names.

This example sends the catalogue cookie and passes the viewer's request
fields to Fetch. Only a render supplies `method`, `headers`, and `body`.
Return the event response with its body still streaming.

```ts
import type { ViewerLiveTransport } from "@mokly/viewer";

const transport: ViewerLiveTransport = ({ url, kind: _kind, ...request }) =>
  fetch(url, { ...request, credentials: "include" });
```

The viewer applies the same response checks to transport reads and its own
requests. If a host builds a `Response`, supply its final `url`. Live JSON
reads accept a final URL on the source origin.
See the [host transport rules](../../../../docs/protocol/mokly-shell-fences.md#host-transport)
and [Deployment and security](../deployment/README.md).

## Live sources

The root entry exports the `ViewerLiveSource` type. Create a live source with
`serveLiveSource({ origin })`. It accepts an HTTP(S) origin as a string or a
`URL` and throws `TypeError` for a path, query, fragment, userinfo, or another
scheme.

Use `MoklyLiveViewerProps` for a live mount and `MoklyViewerProps` for a
publication. Pass a live URL index from the same origin. Live sources read
their own details.
An object index or an index URL on a different origin triggers the failed
catalogue state and `onError` with code `catalogue`. When the index advertises live delivery,
the viewer follows revisions and keeps the selection if Serve restarts.
[Live source contract](../../../../docs/protocol/mokly-viewer-live.md)

Pass `liveStart` with a `state` and `start()` to let the first prop edit start
Serve over stored frames. The viewer holds the edit while the source loads.
See [live start over a stored source](../../../../docs/protocol/mokly-viewer-live.md#live-start-over-a-stored-source)
for the states and retry rules. Use
[`onSourceChange`](../../../../docs/protocol/mokly-viewer-api.md#source-changes)
to read the index and details of the installed source, or to handle a failure.

## `MoklyViewerHandle`

| Method                          | Purpose                                                                          |
| ------------------------------- | -------------------------------------------------------------------------------- |
| `select(partial)`               | Merge a partial selection into the current state                                 |
| `highlightInstance(instance)`   | Highlight one exact instance; pass `null` to clear                               |
| `highlightInstances(instances)` | Atomically highlight several instances; pass an empty array to clear             |
| `highlightElements(elements)`   | Atomically highlight several elements. Pass an empty array to clear              |
| `scrollToInstance(instance)`    | Bring an exact instance into view                                                |
| `scrollToElement(element)`      | Bring an exact element into view                                                 |
| `startPick(target?)`            | Start picking on an inspectable Current view. The default target is `"instance"` |
| `cancelPick()`                  | Idempotently cancel active or pending picking                                    |
| `setStageView(view, options?)`  | Move the canvas to another reader's zoom and centre                              |
| `showPanel()`                   | Open the right panel's sheet on its current tab in the compact layout            |
| `hidePanel()`                   | Close the right panel's sheet in the compact layout                              |
| `showFrame(frame)`              | Show a frame of the shown entry that the reader's choices hide                   |
| `showMarker(id)`                | Move the stage to the part of one of the host's markers                          |

`showPanel()` opens the panel's sheet only in the compact layout while an entry
shows, in place of an open catalogue sheet, and at the current host tab's
`sheetHeight`. In the full layout the panel shows already, so
the call does nothing. `hidePanel()` closes that sheet, so that the stage
shows, such as before a pick. It leaves the catalogue's sheet and the panel of
the full layout as they are.

`showFrame(frame)` takes a `FrameRef`. It turns on the frame's viewport and
scheme in the Frames filter, or picks the frame in the compact layout. It
changes nothing when the shown entry does not have the frame.

`showMarker(id)` moves the stage to the part of one of your `markers`, at the
same zoom. It scrolls the frame's page first when the page shows another place.
In the compact layout the part stands above the place of the panel sheet. An
`unavailable` marker changes nothing.
[Show a marker](../../../../docs/protocol/mokly-viewer-markers.md#show-a-marker)

The default when a frame is absent is to take the zoom about the stage's
centre. With `{ exactFrame: true }`, the viewer applies the view only when
its frame is displayed. A reader move takes priority until its report.
[Stage view](../../../../docs/protocol/mokly-viewer-presence.md#stage-view)

Highlighting, scrolling, and picking are asynchronous because preview frames
can be loading. Await their promises and handle rejection. The
[viewer contract](../../../../docs/protocol/mokly-viewer.md) defines the exact event
order, cancellation, and evidence refresh.

The viewer resolves every element reference before it changes the highlight.
One highlight shows at a time. Each successful highlight call replaces the
previous highlight. An empty instance or element list clears every highlight.
An element highlight draws masks and labels with the element names. Hover and
click keep their usual event rules.

A host highlight ends an active pick. Each call of `highlightInstance`,
`highlightInstances`, or `highlightElements` ends an active pick of either
target once with `onPickEnd({ reason: "cancelled" })`. A call that clears with
`null` or an empty list ends it too. The end comes during the call, before its
promise settles. A call that rejects before it takes over, such as one whose
reference matches no mounted frame, keeps the pick. The Highlight components
switch of the Frames filter, which the reader can turn on, ends an active pick
in the same way. When one of these owners takes over before `onPickStart`, it
cancels the activation. The `startPick` promise then rejects with the
`disposed` code, and no start or end event fires.

An error that your `onPickEnd` throws does not fail the call that ended the
pick. It reaches the page's `error` event unchanged. `cancelPick()` throws it to
you directly, and `select()` throws an error of your `onSelectionChange`. When
a new source ends the pick, the error reaches the React error boundary around
the viewer.

`highlightElements` and `scrollToElement` can reject with these frame adapter
error codes.

| Code               | Cause                                                                                                    |
| ------------------ | -------------------------------------------------------------------------------------------------------- |
| `missing-instance` | No mounted Current frame matches the reference's scope, or no element of the frame matches the reference |
| `unavailable`      | The frame has no element layers                                                                          |

`highlightInstance`, `highlightInstances`, and `scrollToInstance` reject with
`missing-instance` when no shown Current frame holds the instance of a
reference, or when that frame failed to load.

Call `startPick("element")` to pick an element.
`onPickStart` runs after activation. Concurrent calls with the same target
share one activation. A call with a different target cancels the pending or
active pick before it starts the new pick. The viewer's own restore of a pick
after a usage update does not end the pick.

For an element pick, the viewer lists the element layers of the shown Current
frames before activation. A frame without element details offers no element to
pick. The first accepted click on an element ends the pick with
`onPickEnd({ reason: "selected", element })`. The frame suppresses the click's
default action. If the click also names an instance, `onInstanceClick` runs
first.

If a frame of an active element pick loses its element layers, the viewer ends
the pick once with `{ reason: "evidence" }`.

When a frame of an active element pick adopts new usage data, the viewer waits
for the element layers of that frame for the new usage. When the new usage is
ready and valid and the frame lists its layers, the element pick goes on in
that frame, and the host gets no event. When the new usage is not ready or not
valid, or the frame lists no layers, the pick ends once with
`{ reason: "evidence" }`. A click in that frame between
the update and the restart picks nothing. See the
[element pick contract](../../../../docs/protocol/mokly-viewer-element-host-features.md#element-pick).

Newer catalogue data from your app does not restart a pick. You supply it by
replacing `index`, and a new `index` object, URL value, origin of `baseUrl`,
`detail` function, or `frameAdapter` changes the source. The viewer keeps its
shell and its state, and shows the old source until the new index and the
details of the shown entry load. The change ends an active pick of either
target once with `onPickEnd({ reason: "source-change" })`.
See the
[source change rule](../../../../docs/protocol/mokly-viewer-shell-state.md#shell-tree-and-state).

## Package entry points

| Import                     | Purpose                                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `@mokly/viewer`            | `MoklyViewer`, `serveLiveSource`, their types, the frame adapters, `resolveInstance`, the index and detail readers, and `decodeEntryDetail` |
| `@mokly/viewer/styles.css` | The scoped stylesheet of an embedded root; import it once                                                                                   |
| `@mokly/viewer/browser`    | Mounts the standalone Browse shell into the stub that `mokly serve` and `mokly build` deliver                                               |
| `@mokly/viewer/data`       | Pure path functions, directory names, the path grammar, and the prop schema and props value validators, with no React dependency            |

React applications need only the root entry and the stylesheet. Do not import
`@mokly/viewer/browser` in an application-owned React root: it mounts the
standalone shell into the stub's `data-mokly-shell` element, and Serve and
`build` deliver it as `/mokly-viewer/client/shell.js` with React bundled in.

The readers check the format version of an index or a detail that a host reads
itself. A reader returns a typed copy of the document and checks no other
content. Each reader accepts exactly one format number and rejects every other
with a typed
`MoklyVersionError` whose diagnostic reads
`Unsupported Mokly <boundary> version <version>; this viewer supports version <supported>.`
The embedded viewer reports the same failure through `onError` with code
`version`. The
[format version inventory](../../../../docs/protocol/mokly-format-versions.md#version-inventory)
lists every boundary.

`readEntryDetail` returns the whole detail file: the family file of a parent
entry and its variants, or the historical file of a removed entry.
`decodeEntryDetail` returns the entries of that file in file order, the parent
first, as `EntryDetail` values. It is not a reader. Each view holds its own
`usage`. The decoder builds one slot and one range record for each table
record, and one instance record for each table record and `order`. The views
that hold the same record share that object, and each instance shares the
`props` value of its table record.
It throws when a view or a record of the file holds a
[position that names no record](../../../../docs/protocol/mokly-component-usage-records.md#encoded-records),
or when the records name each other in a cycle. A screen, a
component parent, and a removed screen or component also hold the prop schema and the controls of their file, and their
usage lists under the
[usage list rule](../../../../docs/protocol/mokly-entry-details.md#usage-lists).
A current component variant holds no prop schema, control order or usage
lists, and uses those of its parent. It holds its own `controls` only when its
entry in the file holds them, and then uses them in place of the controls of
its parent.

`@mokly/viewer/data` exports the path functions and the directory names
`GENERATED_DIRECTORY` and `VIEWER_DIRECTORY` of the
[artifact path contract](../../../../docs/protocol/mokly-artifact-paths.md), the
grammar functions `isPathSegment`, `isEntryPath`, and `isWindowsDeviceName` of
the [path contract](../../../../docs/protocol/mokly-paths.md), the link grammar
functions `isLinkPath` and `isLogicalFragment` of the
[authoring links](../../../../docs/protocol/mokly-authoring.md#links), and the
profile validators `validatePropSchema`, `validateProps`, and
`validatePropValues` of the
[entry props contract](../../../../docs/protocol/mokly-entry-props.md#prop-schema-profile),
which generate no code; it has no React dependency.

`validatePropValues(schema, value, context?)` checks one complete props value
against a schema that the core already accepted. It does not check the schema
again. `validateProps` checks the schema with `validatePropSchema` first, then
checks the value in the same way. Each returns the checked props, or throws an
error whose message names the context and the exact property path.

`catalogueSearch(index, query, view?)` lists the current entries of a
catalogue index that the shell's
[search rule](../../../../docs/protocol/mokly-folders.md#titles) keeps for
`query`, in the order of the catalogue's tree. Each entry gives its `path`,
`title`, `kind` (`screen`, `component`, `use-case`, or `document`), its parent
in `variantOf` for a variant, and `changed`, whether Changes includes it.
Pages, removed entries and the entries below a hidden folder are not listed.
With `view` set to `changes`, only the entries that Changes includes are
listed, hidden folders included. A host that lists the
catalogue's entries itself, such as a command palette, uses it so that its
search finds what the shell's search finds.
