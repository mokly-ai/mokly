# API reference

This page belongs to the [`@mokly/viewer` README](../../README.md). It lists the props, the handle methods, and the package entry points.

## `<MoklyViewer>`

| Prop                                 | Purpose                                                                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `index`                              | The catalogue index v10 as an object, or its absolute HTTP(S) URL                                                                  |
| `detail`                             | Function from an entry path and an optional snapshot id to one entry detail v4, its URL, or a promise of either                    |
| `baseUrl`                            | Required origin root for an object `index`; invalid for a URL `index`                                                              |
| `frameAdapter`                       | Preview transport; defaults to `sameOriginAdapter()`                                                                               |
| `theme`                              | Interface appearance, independent of preview selection; defaults to `"auto"`                                                       |
| `defaultSelection`                   | Partial initial selection for uncontrolled mode                                                                                    |
| `selection`                          | Complete host-owned `ViewerSelection`                                                                                              |
| `onSelectionChange`                  | Receives viewer selection proposals                                                                                                |
| `slots`                              | Host content for `topBarStart`, `topBarCenter`, `topBarEnd`, `railStart`, `railEnd`, `sidePanel`, `stageOverlay`, and `emptyState` |
| `markers`                            | Host-owned content anchored to component instances                                                                                 |
| `onMarkerChange`                     | Reports each marker as visible, hidden, or unavailable                                                                             |
| `remoteCursors`                      | The pointers of other readers, which the canvas draws on the frames that they name                                                 |
| `remoteSelections`                   | The canvas selections of other readers, which Inspect draws outside the reader's own                                               |
| `readers`                            | The entries that other readers read, which the catalogue draws on each entry's row                                                 |
| `onStagePointer`                     | Reports the reader's pointer by its nearest frame, or `null` off the stage                                                         |
| `onStageViewChange`                  | Reports the canvas zoom and centre, and whether the reader's own input moved them                                                  |
| `onStageSelectionChange`             | Reports the selected frame or instance on the canvas, or `null`                                                                    |
| `onScreenNavigate`                   | Reports committed navigation for host routing                                                                                      |
| `onInstanceHover`, `onInstanceClick` | Reports interaction with inspectable component instances                                                                           |
| `onPickStart`, `onPickEnd`           | Reports the instance-picking lifecycle                                                                                             |
| `onError`                            | Reports safe errors with code `catalogue`, `version`, `selection`, `frame`, `comparison`, or `markers`                             |
| `ref`                                | Exposes the `MoklyViewerHandle` methods below                                                                                      |

The top bar places `topBarStart` after the Mokly mark, `topBarCenter` in the
middle of the bar, and `topBarEnd` after the search. `sidePanel` takes
`{ content, width }`, and `stageOverlay` takes `{ content, pointerEvents }`,
where the host chooses `"none"` or `"auto"`. `emptyState` replaces only the
home body when no entry is selected.

When the viewer unmounts, its stage callbacks clear the last active pointer,
view, and selection. [Viewer presence](../../../../docs/protocol/mokly-viewer-presence.md#end-of-reports)

## `MoklyViewerHandle`

| Method                          | Purpose                                                              |
| ------------------------------- | -------------------------------------------------------------------- |
| `select(partial)`               | Merge a partial selection into the current state                     |
| `highlightInstance(instance)`   | Highlight one exact instance; pass `null` to clear                   |
| `highlightInstances(instances)` | Atomically highlight several instances; pass an empty array to clear |
| `scrollToInstance(instance)`    | Bring an exact instance into view                                    |
| `startPick()`                   | Start component picking after the current view is inspectable        |
| `cancelPick()`                  | Idempotently cancel active or pending picking                        |
| `setStageView(view, options?)`  | Move the canvas to another reader's zoom and centre                  |

The default when a frame is absent is to take the zoom about the stage's
centre. With `{ exactFrame: true }`, the viewer applies the view only when
its frame is displayed. A reader move takes priority until its report.
[Stage view](../../../../docs/protocol/mokly-viewer-presence.md#stage-view)

Highlighting, scrolling, and picking are asynchronous because preview frames
can be loading. Await their promises and handle rejection. The
[viewer contract](../../../../docs/protocol/mokly-viewer.md) defines the exact event
order, cancellation, and evidence refresh.

## Package entry points

| Import                     | Purpose                                                                                                                          |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `@mokly/viewer`            | `MoklyViewer`, its types, the frame adapters, `resolveInstance`, and the readers of the catalogue index and the entry detail     |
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
