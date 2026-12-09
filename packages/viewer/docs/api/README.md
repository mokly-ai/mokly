# API reference

This page belongs to the [`@mokly/viewer` README](../../README.md). It lists the props, the handle methods, and the package entry points.

## `<MoklyViewer>`

| Prop                                 | Purpose                                                                                                                                                       |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index`                              | The catalogue index v10 as an object, or its absolute HTTP(S) URL                                                                                             |
| `detail`                             | Function from an entry path and an optional snapshot id to one entry detail v4, its URL, or a promise of either                                               |
| `baseUrl`                            | Required origin root for an object `index`; invalid for a URL `index`                                                                                         |
| `credentials`                        | `ViewerCredentials`, the credential mode of viewer-owned artifact requests. Defaults to `"omit"`                                                              |
| `live`                               | `ViewerLiveSource` for following Serve. Requires a URL `index` on the same origin                                                                             |
| `frameAdapter`                       | Preview transport; defaults to `sameOriginAdapter()`                                                                                                          |
| `theme`                              | Interface appearance, independent of preview selection; defaults to `"auto"`                                                                                  |
| `defaultSelection`                   | Partial initial selection for uncontrolled mode                                                                                                               |
| `selection`                          | Complete host-owned `ViewerSelection`                                                                                                                         |
| `onSelectionChange`                  | Receives viewer selection proposals                                                                                                                           |
| `slots`                              | Host content for `topBarStart`, `topBarCenter`, `topBarEnd`, `railStart`, `railEnd`, `changesStart`, `hostTab`, `sidePanel`, `stageOverlay`, and `emptyState` |
| `panelTab`                           | Host-owned tab of the right panel: `"inspect"`, `"changes"`, or the `id` of the host tab                                                                      |
| `onPanelTabChange`                   | Receives each tab of the right panel that the reader chooses, and without `panelTab` each change of the tab                                                   |
| `markers`                            | Host-owned content anchored to component instances                                                                                                            |
| `onMarkerChange`                     | Reports each marker as visible, hidden, or unavailable                                                                                                        |
| `onScreenNavigate`                   | Reports committed navigation for host routing                                                                                                                 |
| `onInstanceHover`, `onInstanceClick` | Reports interaction with inspectable component instances                                                                                                      |
| `onPickStart`, `onPickEnd`           | Reports the instance-picking lifecycle                                                                                                                        |
| `onError`                            | Reports safe errors with code `catalogue`, `version`, `selection`, `frame`, `comparison`, or `markers`                                                        |
| `ref`                                | Exposes the `MoklyViewerHandle` methods below                                                                                                                 |

The top bar places `topBarStart` after the Mokly mark, `topBarCenter` in the
middle of the bar, and `topBarEnd` after the search. `changesStart` adds
content to the right panel's Changes tab. `hostTab` takes
`{ id, label, icon, content, width }` and adds one tab to the right panel, after
Inspect and Changes: its body holds `content`, and while it is the current
tab, the compact layout's dock draws `icon` and `label`.
While the host tab is current, the floating panel uses the optional `width` in
CSS pixels, minus `28px` below a viewport width of `73.75rem`.
The canvas keeps clear of the floating panel, which defaults to Inspect's
width, and the compact layout's sheet uses its own width. Pass `panelTab` with
`onPanelTabChange` to choose the shown tab, such as from a control of your
own. A value that names no tab of the panel shows Inspect. The viewer can
mount `content` again, for example after a screen change, so keep the tab's
state, such as a draft or the scroll position of a list, in your own app.
`sidePanel` takes `{ content, width }`, and `stageOverlay` takes
`{ content, pointerEvents }`, where the host chooses `"none"` or `"auto"`.
`emptyState` replaces only the home body when no entry is selected.

## Live sources and credentials

The root entry exports the `ViewerCredentials` type, `"omit" | "include"`, and
the `ViewerLiveSource` type. Create a live source with
`serveLiveSource({ origin })`. It accepts an HTTP(S) origin as a string or a
`URL` and throws `TypeError` for a path, query, fragment, userinfo, or another
scheme.

For live streams, `include` sets `EventSource.withCredentials`. Browsers use
their same-origin credential policy when this flag is false.

An index URL on a different origin triggers the failed catalogue state and
`onError` with code `catalogue`. When the index advertises live delivery,
the viewer follows revisions and keeps the selection if Serve restarts.
[Live source contract](../../../../docs/protocol/mokly-viewer-live.md)

## `MoklyViewerHandle`

| Method                          | Purpose                                                              |
| ------------------------------- | -------------------------------------------------------------------- |
| `select(partial)`               | Merge a partial selection into the current state                     |
| `highlightInstance(instance)`   | Highlight one exact instance; pass `null` to clear                   |
| `highlightInstances(instances)` | Atomically highlight several instances; pass an empty array to clear |
| `scrollToInstance(instance)`    | Bring an exact instance into view                                    |
| `startPick()`                   | Start component picking after the current view is inspectable        |
| `cancelPick()`                  | Idempotently cancel active or pending picking                        |

Highlighting, scrolling, and picking are asynchronous because preview frames
can be loading. Await their promises and handle rejection. The
[viewer contract](../../../../docs/protocol/mokly-viewer.md) defines the exact event
order, cancellation, and evidence refresh.

## Package entry points

| Import                     | Purpose                                                                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `@mokly/viewer`            | `MoklyViewer`, `serveLiveSource`, their types, the frame adapters, `resolveInstance`, and the catalogue index and detail readers |
| `@mokly/viewer/styles.css` | The scoped stylesheet of an embedded root; import it once                                                                        |
| `@mokly/viewer/browser`    | Mounts the standalone Browse shell into the stub that `mokly serve` and `mokly build` deliver                                    |
| `@mokly/viewer/data`       | Pure path functions, directory names, the path grammar, and the prop schema and props value validators, with no React dependency |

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
