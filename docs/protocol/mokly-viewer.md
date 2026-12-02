# Embeddable Mokly Viewer

Status: Some cleanup errors from removed host content can become catalogue failures. The [host content cleanup item](../../plans/follow-ups/host-content-cleanup-errors.md) owns that fix. Inspect's head and its recovery wait for [Milestone 4](../../plans/smaller-catalogue-json.md#milestone-4-inspector-head-waits-for-its-detail).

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
- `./data` exports, with no React dependency, the pure path functions and directory names of the [artifact path contract](./mokly-artifact-paths.md), the path grammar of the [path contract](./mokly-paths.md), the link grammar of the [authoring links contract](./mokly-authoring.md#links), and the prop schema validators of the [entry props contract](./mokly-entry-props.md#prop-schema-profile); `./styles.css` is the stylesheet of an embedded root.

The viewer renders every element of its shell with the components of the
[shared UI package](./mokly-ui-package.md), and every style rule of its shell
comes from that package.

Every delivery renders the shell from data in the browser.

The [viewer API declarations](./mokly-viewer-api.md) define the props, event
payloads, and imperative handle.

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
fences every detail under the rules below. It does not check the other
content of a document of a supported version, except that a detail file whose view holds a
reference that names no record of its table fails as a fetch fails. It reads that content as the
[read model](./mokly-catalogue.md) and the [entry details](./mokly-entry-details.md). Decision: a
receiver checks the read model once, when it accepts an upload under the
[upload check](./mokly-upload-validation.md#catalogue-content), and no viewer
checks it. A check in every viewer either ships the core's readers, which add
at least 350 KB gzip and slow the first read of a large index, or keeps a
second copy of the rules, and the two copies drift.

`detail` supplies one detail file. The viewer calls it with the path of a
current family's parent, or with a removed entry's path and its `snapshotId`,
when it commits a selection whose file it does not hold. A current variant
uses its parent's family file. The stage, Props, Usage and the text of
Inspect's head that the details carry wait for all route details under the
[route delivery rules](./mokly-shell-fences.md#fetch-and-fences).
The result is a detail object, a URL on
the artifact origin root, or a promise of either. A URL is fetched under the
fetch rules of the shell delivery contract: same origin, `credentials: "omit"`,
no redirect outside the origin. A static viewer also reads `mokly-viewer/deployment.json` at the
catalogue origin root with each detail request of an in-shell navigation, on the first in-shell navigation
to a screen whose family file arrived with another entry, and before a comparison or removed-entry
request when it fetched the index from a URL. An object index does not request
the file. It does not request the file on the first load. The standalone shell
keeps the same check for static catalogues.
The viewer accepts a current family file only when its `revision`, then its
`detailId`, then its identity match the installed index. It accepts a
historical file only when its identity, path record, `snapshotId`, and
`detailId` match the index. On a revision mismatch, the embedded viewer
requests the index once. If the revision still disagrees after that request,
the entry is unavailable with retry. A deployment file with another
`deploymentId`, or a current family file whose `detailId` differs from the
index at the same revision, emits one `onError` and keeps the installed state and
loading stage. A detail whose identity does not match leaves the entry
unavailable with retry. A missing or unreadable deployment file
changes nothing. Serve viewers do not request it. A detail that arrives after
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
content takes focus at once.

| Try again of                     | Status                                    | Content                                                       |
| -------------------------------- | ----------------------------------------- | ------------------------------------------------------------- |
| The catalogue                    | `Loading catalogue…`                      | The main region                                               |
| A preview frame                  | Its `<iframe>`, busy while it loads       | The same `<iframe>`                                           |
| The comparison or a compared row | The comparison stage, busy while it loads | The same stage                                                |
| The routed stage                 | `Loading preview…`                        | The first preview frame                                       |
| Props                            | `Loading props…`                          | The panel heading                                             |
| Usage                            | `Loading usage…`                          | The first section heading                                     |
| Inspect's head                   | `Loading description…`                    | The description, or the entry's title when the entry has none |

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
`topBarEnd` after the search and the end control, in the order of the
[shell design](./mokly-shell-design.md#layout); `railStart` and `railEnd`
adjoin the catalogue. `changesStart` adds host content to the Changes tab of
the right panel, after the change stepper and before Compared, as the
[Changes tab](./mokly-changes-controls.md#changes-tab) defines. `sidePanel`
adds a host-owned panel beside the stage with host-specified width; the host
owns its responsive content and accessible controls. `stageOverlay` covers
only the stage; the host explicitly chooses pointer events, using `none` for
passive annotations, and it cannot silently intercept shell navigation.
`emptyState` replaces only the home guidance that shows while nothing is
selected, not loading, fetch errors, missing current screens or unavailable
evidence. Omitted slots add no visible space or controls. Slot children are
ordinary React children of the shell tree and may rerender without resetting
viewer state; the shell never reaches into their DOM or event handlers. The
separate marker layer positions host React content on exact instances; it is
not a general stage overlay and exposes no raw geometry.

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
squeeze the search at mid widths. At a container width of 560px or less, the
compact bar holds, in one row: the mark, `topBarStart`, which takes the free
room and lets its content truncate, `topBarCenter` where a host fills it, the
search control, the end control and `topBarEnd`. There the package-owned
search field becomes a 30px square search control. Activating it opens a
full-width search surface over the same row, focuses an input at least 160px
wide down to a 320px viewer, and leaves every host slot subtree mounted.
Close or Escape restores the search control and its focus. This behaviour
follows the viewer container, not the browser viewport.

## Theming And Ownership

`theme` selects an embedded root's interface appearance as `"auto"`, `"light"`
or `"dark"`; omission means Auto. `selection.colorScheme` independently
selects the preview colour scheme that the
[appearance contract](./mokly-viewer-appearance.md#interface-appearance-and-frame-schemes)
defines, so either preview scheme can sit inside either interface appearance.
Changing `theme` updates only the root and preserves frame sessions,
selection, temporary props, inspection and host slots. Standalone Browse
instead renders one Appearance selector, and the
[standalone appearance control](./mokly-viewer-appearance-standalone.md#choosing-a-value)
defines what a choice changes.

Import `@mokly/viewer/styles.css` once. Its public custom properties, the
accent and the top-bar insets, and its internal ownership follow the
[shell design](./mokly-shell-design.md#consumer-tunable-custom-properties) and
[brand contract](./mokly-shell-brand.md).

Every rule of `styles.css` comes from the
[shared UI package](./mokly-ui-package.md#stylesheets), apart from the
`@font-face` rules of the shell fonts. The rules are unlayered, so a host rule
competes with them by specificity and order. Decision: unlayered rules, not a
cascade layer, because a host reset or a host layer declared later would
otherwise restyle the package components, and one cascade then serves hosts,
direct users of the package, and the design mockups.

The rules exclude the host page and slot content without an `@scope` rule,
under the [theme rules](./mokly-ui-package.md#theme-and-host-pages) of the
package. Decision: no `@scope` rule, because a browser without `@scope`
support drops the whole block and shows an unstyled viewer. Do not inject host
CSS into frames.

The host must give the viewer's containing element a definite height. The
viewer fills that height, clips its outer shell and owns scrolling within the
stage and other bounded shell regions; the embedding document must not be the
stage scroll container.

## Shell Tree And State

The [viewer selection contract](./mokly-viewer-selection.md#shell-tree-and-state)
defines the shell tree and its state.

## Host Independence

The viewer fetches only the index, the details, documents, removed previews,
and comparison generation files of its artifact origin root, under the fetch
rules of the [shell delivery contract](./mokly-shell-delivery.md#fetch-and-fences).
It sends no telemetry and reads no cookies. Consumer code never
enters the browser through the viewer. The
[frame probe](./mokly-frame-probe.md) script is the one React-free part of the
package. Several viewers can mount in one document with independent state, and
each cleans up on unmount.
