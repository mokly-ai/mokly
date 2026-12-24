# Embeddable Mokly Viewer

Status: Some cleanup errors from removed host content can become catalogue failures. The host content cleanup item (`plans/follow-ups/host-content-cleanup-errors.md`) owns that fix. A press on a catalogue link that slot content draws through a portal still opens the entry in the viewer, which the follow-up item for portal links (`plans/follow-ups/host-portal-links-open-entries.md`) fixes. A viewer mounted inside another viewer's slot can still take the outer viewer's right panel width before it sets its own, which the follow-up item for a nested viewer (`plans/follow-ups/nested-viewer-inherits-panel-width.md`) fixes. The stage still waits for the route details, and the Try again of the routed stage still moves focus to `Loading preview…`, until the private plan Smooth screen switch (`plans/smooth-screen-switch.md` of `mokly-ai/mokly-cloud`) draws the section from the index in Milestone 3 (`plans/smooth-screen-switch.md#milestone-3-the-section-from-the-index`).

## Package And Props

`@mokly/viewer` is an MIT, ESM npm package with declarations and React and React DOM
`>=19.0.0` peers. `@mokly/mokly` depends on its exact released version. The
viewer never imports the CLI, Node built-ins, Git, or consumer code, and it
renders only in the browser. Its shared shapes are the
[generated types](../../packages/model/src/generated/catalogue/)
of the model.
The package has four entry points:

- The root React entry exports `MoklyViewer`, its types, the frame adapters,
  `resolveInstance`, and the readers of the catalogue index and the entry
  detail. A React host renders the viewer in the browser with its own React.
- The `./browser` entry mounts the standalone Browse shell into the
  `data-mokly-shell` element of the stub that the
  [shell delivery contract](./mokly-shell-delivery.md) defines. Serve and
  `build` deliver it as `/mokly-viewer/client/shell.js`.
- `./data` exports, with no React dependency, the pure path functions and directory names of the [artifact path contract](./mokly-artifact-paths.md), the path grammar of the [path contract](./mokly-paths.md), the link grammar of the [authoring links contract](./mokly-authoring.md#links), the prop schema validators of the [entry props contract](./mokly-entry-props.md#prop-schema-profile), and `catalogueSearch`, which the root entry also exports and which lists the current entries of a catalogue index that the [search rule](./mokly-folders.md#titles) keeps, in tree order; `./styles.css` is the stylesheet of an embedded root.

The viewer renders every element of its shell with the components of the
[shared UI package](./mokly-ui-package.md), and every style rule of its shell
comes from that package.

Every delivery renders the shell from data in the browser.

The [viewer API declarations](./mokly-viewer-api.md) define the props, event
payloads, and imperative handle. [Viewer presence](./mokly-viewer-presence.md) defines the props and callbacks that show other readers.

`InstanceRef` is the [instance contract](./mokly-instances.md); `ViewerMarker`
and `MarkerState` are the [marker contract](./mokly-viewer-markers.md).
`ScreenNavigateEvent` names the destination by `screenPath`. Its `snapshotId`
is present when the committed historical record has an opaque identity that
the index publishes, and absent otherwise. The event has no `route`,
`variantId`, or `kind`: hosts resolve the entry through the index and use
`viewHref(path)` of the [artifact path contract](./mokly-artifact-paths.md)
for its shell URL.

`index` is the catalogue index. For an object source, `baseUrl` is
required and supplies the HTTP(S) artifact origin root. A URL or string source
must be an absolute HTTP(S) URL; its validated final response URL establishes
that root, and `baseUrl` is invalid for it. Do not resolve artifact paths
relative to the embedding application.

The viewer checks the version of every index, detail, and live descriptor
under the [version gates](./mokly-viewer-namespace.md#version-gates), and it
fences every detail under the fence rules below. It does not check the other
content of a document of a supported version, except that a detail file with a
[position that names no record](./mokly-component-usage-records.md#encoded-records)
or a cycle of positions fails as a fetch fails. It reads that content as the
[read model](./mokly-catalogue.md) and the [entry details](./mokly-entry-details.md).
Decision: a
receiver checks the read model once, when it accepts an upload under the
[upload check](./mokly-upload-validation.md#catalogue-content), and no viewer
checks it. A check in every viewer either ships the core's readers, which add
at least 350 KB gzip and slow the first read of a large index, or keeps a
second copy of the rules, and the two copies drift.

For a source without `live`, `detail` supplies one detail file. The viewer
calls it with the path of a current family's parent, or with a removed entry's
path and its `snapshotId`, when it commits a selection whose file it does not
hold. A current variant uses its parent's family file. Props, Used by and the
text of the Browse tab's head that the details carry wait for all route details
under the [route delivery rules](./mokly-shell-fences.md#fetch-and-fences). The
stage does not wait for them: it draws the section from the index and loads
its frames beside the detail.
The result is a detail object, a URL on
the artifact origin root, or a promise of either. A URL is fetched under the
fetch rules of the shell delivery contract: same origin, `credentials: "omit"`,
no redirect outside the origin. A viewer with a
[live source](./mokly-viewer-live.md) reads its own details from the index's
generation. A static viewer also requests
`mokly-viewer/deployment.json`, and Serve viewers do not.
The [fetch and fence rules](./mokly-shell-fences.md#fetch-and-fences) say
when it requests the file, which fields of a detail file must match the
installed index, and what an embedded host receives when one does not. A
detail that arrives after
the selection moved on, or that a newer selection does not need, is discarded.
Sources are host-supplied transports, not permission for viewer telemetry. A fetch failure
renders an explicit error and retry state and emits `onError`. A document of a
supported version that the shell cannot render, a detail file included,
replaces the whole catalogue with its failure state and Try again, and the
embedded viewer emits one `onError` with `code: "catalogue"`.
That error does not reach the host's React tree. Decision: the viewer catches
the error itself, because without a host error boundary an uncaught error
unmounts the host's whole React root. A version failure
shows the headline of the [version contract](./mokly-viewer-namespace.md)
without an action and emits `onError` with `code: "version"`, the headline, and
the details. Missing data is never replaced by examples or invented counts.

Omitted `frameAdapter` uses `sameOriginAdapter()`. Cross-origin hosts
explicitly provide `postMessageAdapter({ frameOrigin })` under the
[adapter protocol](./mokly-frame-adapter.md). One adapter can mount several
independent frames; it owns no global document state.
A preview frame whose mount rejects, or whose session fails after it loaded,
shows `This preview could not be loaded.` below the frame with `Try again`.
Try again mounts that frame again and keeps the rest of the shell as it is. A
mount that rejects with `version` shows `This preview was built with an older
version of Mokly. Update Mokly in the project, then publish it again.` without
`Try again`. An
inspection error, such as the box limit, leaves the preview usable and shows no
such line.

Try again leaves the page when the reader presses it, so focus moves on. It
moves to the status that replaces the button, and then to the content that
replaces the status. When the reader moved focus to another element in the
meantime, focus stays there. An element that shows both the load and the
content takes focus [as soon as it can](./mokly-viewer-selection-canvas.md#clicks-by-tab).

| Try again of                            | Status                                       | Content                                                       |
| --------------------------------------- | -------------------------------------------- | ------------------------------------------------------------- |
| The catalogue                           | `Loading catalogue…`                         | The main region                                               |
| A preview frame                         | Its `<iframe>`, busy while it loads          | The same `<iframe>`                                           |
| The comparison or a compared row        | The comparison stage, busy while it loads    | The same stage                                                |
| The routed stage                        | Its first preview frame, busy while it loads | The same frame                                                |
| The previous version of a removed entry | `Loading previous version…`                  | The first frame of its section                                |
| Props                                   | `Loading props…`                             | The panel heading                                             |
| Used by                                 | `Loading usage…`                             | The heading of Used by                                        |
| The Browse tab's head                   | `Loading description…`                       | The description, or the entry's title when the entry has none |

Decision (2026-11-20): one rule covers each Try again of the shell, so a
keyboard or screen-reader reader always finds the recovery. Focus that stays
where the browser puts it was rejected, because the browser moves it to the
page body.

## Selection, Events And Imperative Use

The [viewer selection contract](./mokly-viewer-selection.md) defines
selection, events, and the imperative handle.

## Rendered Features And Slots

The viewer renders the [Browse shell](./mokly-runtime.md),
[component pages](./mokly-component-explorer.md) and
[navigation](./mokly-navigation.md): catalogue trees and filters, route chrome,
responsive frames and controls, comparisons, inspection and ordered flows,
with their accessibility, responsive, unavailable, loading and empty states.
Documents render in one frame, one document per scheme and no viewport axis
([documents](./mokly-documents.md)); a moved entry reads `Moved` with its
previous path in details ([moves](./mokly-moves.md)). Removed entries load the
historical documents of their [previous version](./mokly-removed-previews.md)
only from the advertised comparison generation. The
[inspector](./mokly-component-inspector-design.md) shows the workspace of the
entry detail in every delivery: Used by, Affected screens, related changed
components, and input changes with Before and Current props.
A current component variant shows Used by and Affected lists from its parent's
detail. A removed variant shows those lists from its own detail.

Slots are optional React-owned content containers. The top bar places
`topBarStart` after the Mokly mark, `topBarCenter` in its middle column, and
`topBarEnd` after the end control, in the order of the [shell
design](./mokly-shell-design.md#layout); `railStart` and `railEnd` adjoin the
catalogue. `changesStart` adds host content to the Changes tab of the right
panel, after the change stepper and before Compared, as the [Changes
tab](./mokly-changes-controls.md#changes-tab) defines. `statusEnd` adds host
content after the change status in the head that names the shown entry: the
section's head on a wide canvas, and the entry bar of the compact layout.
`hostTabs` adds the host's own [host
tabs](./mokly-viewer-api.md#host-tab) to the right panel. `sidePanel` adds a
host-owned panel beside the stage with host-specified width; the host owns its
responsive content and accessible controls. `stageOverlay` covers only the
stage; the host explicitly chooses pointer events, using `none` for passive
annotations, and it cannot silently intercept shell navigation. `emptyState`
replaces only the home guidance that shows while nothing is selected, not
loading, fetch errors, missing current screens or unavailable evidence. Omitted
slots add no visible space or controls. Slot children are ordinary React
children of the shell tree and may rerender without resetting viewer state; the
shell never reaches into their DOM or event handlers. The separate marker layer
positions host React content on exact instances and elements; it is not a
general stage overlay and exposes no raw geometry.

The embedded top bar is one 48px row even when every top-bar slot is present.
`topBarStart` fills the free room of the start column, so its content can fill
it, and that content starts right after the mark. Above a container width of
560px, while `topBarStart` holds content, `topBarCenter` sits in the middle of
the bar, measured between its start and end padding, whatever the start and
end slots hold. Decision: an optional centre slot that the bar places, not
host content that centres itself inside `topBarStart`, because only the bar's
own middle column stays centred whatever its other parts hold. While
`topBarStart` is empty and `topBarCenter` holds content, `topBarCenter` takes
the free room of the bar instead, at every container width, from right after
the mark. Its content can grow into that room and truncate when the room runs
short, and the end column keeps the width of its content. Decision: the free
room, not the middle of the bar, because beside an empty start slot the equal
outer columns give the empty start column as much room as the end column and
squeeze the centre at mid widths. At a container width of 560px or less, the
compact bar holds, in one row: the mark, `topBarStart`, which takes the free
room and lets its content truncate, `topBarCenter` where a host fills it, the
end control and `topBarEnd`. This behaviour follows the viewer container, not
the browser viewport. The bar holds no search at any width: the
[catalogue search](./mokly-shell-design-search.md) stands in the catalogue.

## Theming And Ownership

The [viewer theming contract](./mokly-viewer-theming.md#theming-and-ownership)
defines the theme, the stylesheet and the containing element of the viewer.

## Shell Tree And State

The [viewer shell state contract](./mokly-viewer-shell-state.md#shell-tree-and-state)
defines the shell tree and its state.

## Host Independence

The viewer fetches only the index, the details, documents, removed previews,
and comparison generation files of its artifact origin root.
With a [live source](./mokly-viewer-live.md), it also reads the live descriptor,
event stream, render route, preview expiry, and the stylesheets and fonts of
comparison panes and historical previews. The
[fetch and transport rules](./mokly-shell-fences.md#host-transport) apply.
It sends no telemetry and reads no cookies. Consumer code never
enters the browser through the viewer. The
[frame probe](./mokly-frame-probe.md) script is the one React-free part of the
package. Several viewers can mount in one document with independent state, and
each cleans up on unmount.
