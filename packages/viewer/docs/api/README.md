# API reference

This page belongs to the [`@mokly/viewer` README](../../README.md). It lists the props, the handle methods, and the package entry points.

## `<MoklyViewer>`

| Prop                                 | Purpose                                                                                                                            |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `index`                              | The catalogue index v11 as an object, or its absolute HTTP(S) URL                                                                  |
| `detail`                             | Function from a family's parent path, or a removed entry's path and snapshot id, to one entry detail v5, its URL, or a promise     |
| `baseUrl`                            | Required origin root for an object `index`; invalid for a URL `index`                                                              |
| `frameAdapter`                       | Preview transport; defaults to `sameOriginAdapter()`                                                                               |
| `theme`                              | Interface appearance, independent of preview selection; defaults to `"auto"`                                                       |
| `defaultSelection`                   | Partial initial selection for uncontrolled mode                                                                                    |
| `selection`                          | Complete host-owned `ViewerSelection`                                                                                              |
| `onSelectionChange`                  | Receives viewer selection proposals                                                                                                |
| `slots`                              | Host content for `topBarStart`, `topBarCenter`, `topBarEnd`, `railStart`, `railEnd`, `sidePanel`, `stageOverlay`, and `emptyState` |
| `markers`                            | Host-owned content anchored to component instances                                                                                 |
| `onMarkerChange`                     | Reports each marker as visible, hidden, or unavailable                                                                             |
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
| `@mokly/viewer`            | `MoklyViewer`, its types, the frame adapters, `resolveInstance`, the index and detail readers, and `decodeEntryDetail`           |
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
