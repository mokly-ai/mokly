# Viewer Selection, Events And Imperative Use

Status: A cleanup error of host slot or marker content that a teardown removes can still become a catalogue error, until the host content cleanup item (`plans/follow-ups/host-content-cleanup-errors.md`) moves host content above the catalogue catcher. An obsolete `highlightElements` call can still end the activation of a new pick, until the three pick end paths item (`plans/follow-ups/pick-end-at-another-owner-has-three-paths.md`) gives the end at another owner one path.

This continues the [embeddable viewer contract](./mokly-viewer.md), which
defines the props and the types that this page uses.

## Selection, Events And Imperative Use

`screenPath` names one catalogue entry path: a screen, page, document, use
case, component, or a screen or component [variant](./mokly-variants.md); null
selects home. A path with no current or removed entry shows the not-found view
with usable navigation. A variant of either kind is selected by its own path;
selecting a component parent shows the parent's own view, rendered from its
own props, and there is no separate variant selection field. `view` selects
the All/Changes **catalogue filter**, not a comparison mode. Logical fragments
and comparison mode keep their route and runtime state.

`snapshotId` is the optional opaque identity published beside a removed entry
of any kind. With it, the pair must resolve exactly one removed record; an
unknown, stale, or cross-catalogue identity is unavailable. A path-only
selection of a removed record normalizes to its published identity when
present. A current and a removed record never share a path. When a newer
index arrives, the selected removed record is matched by its identity; a
replaced or missing record becomes unavailable without
retargeting. The `snapshot` query of the removed entry's `/view/<path>/` URL,
its survival across axis and filter changes, and its removal by navigation to
current content follow the
[shell destination contract](./mokly-shell-destinations.md). Direct URLs and
Back/Forward restore the exact record, and titles, breadcrumbs, the right panel,
status, active rows, preview lookup, and navigation events always use it.
Removed screens expose only their read-only previous version, with no
component picking, inspection, or comparison action.

Defaults are home, All, Both, Light, empty search and no tags, overridden once
by `defaultSelection`. A [new source](./mokly-viewer-shell-state.md) that comes
with a changed `defaultSelection` starts from these defaults again. A new
source with an equal `defaultSelection` keeps the reader's selection, and a
changed `defaultSelection` alone changes nothing. `selection` supplies the complete controlled state;
when present, require `onSelectionChange` and do not also accept
`defaultSelection`. A user action or imperative `select` merges a partial
update into current state, validates it and emits a complete next state only
if changed. Controlled changes stay proposals until the host supplies them
back; incoming props do not echo an event. Uncontrolled mode commits the next
state itself. An invalid selection prop renders the unavailable state and
emits one selection error. An invalid imperative selection rejects before it
commits. A viewer [following Serve](./mokly-viewer-live.md#following-serve)
checks new host selections against its installed index. An opening or new
host selection can name a well-formed snapshot absent from that index. The
viewer reports one selection error and shows the missing entry with its shell
and stream active. A new selection binds to the path or the exact snapshot
it selected. An accepted reader proposal can set a new binding for the same
path. Filters, axes, revisions, and a Serve restart keep the binding. A
path-based binding shows the current entry when present, the removed record
while only that record exists, and the missing state when neither exists.
The historical preview uses its snapshot on the route. An exact snapshot
binding shows only that snapshot, and recovers when the index lists it again.

A partial selection that explicitly supplies
`screenPath` without `snapshotId` returns to current content and clears a
historical selection; viewport, scheme, filter, search and tag changes keep
it. Shell links and pending route intents propose `{ screenPath, snapshotId }`
atomically. On a screen, the Browse tab's
[Variants list](./mokly-component-inspector-design.md#browse) links to the
parent's own entry and its variant entries, proposing `select({ screenPath })`
for the chosen entry. On a component's variant set, choosing a variant on the
wide canvas selects the variant's Light frame in place, under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) contract.
In the compact layout, the choice opens the variant's entry and proposes
`{ screenPath, colorScheme }` to a controlled host as one selection, with the
scheme of the variant's chosen frame. Comparison mode across siblings follows
[variant navigation](./mokly-variant-navigation.md). A committed selection
replaces frames and announces `onScreenNavigate` once. Switching control mode
requires remounting. Never mutate supplied objects or arrays.

The viewer rebuilds `variantOf` for current and removed entries of both kinds
from the index, so its hierarchy, breadcrumbs, details rows, aggregate mark,
and removed-variant adoption match Serve; removed variants attach only to a
current non-variant parent, otherwise each stays one flat fallback row, and
every removed entry appears exactly once. A catalogue row opens its own
entry under Changes, including a parent whose variants changed. A link that
the reader activates under Changes keeps the sticky axes, as under the
[Changes screen controls](./mokly-changes-controls.md#screen-controls), unless
the link carries a valid explicit axis under the shell destination contract.
Sticky axes survive shell links, imperative `select` calls and supplied
selection props.

Free text and tags follow the single [search rule](./mokly-folders.md#titles).
Public selection carries the normalized phrase as `search` and the deduplicated
list as `tags`; the visible input displays those tags as `tag:` terms.
Navigation proposes any filter clearing needed to reveal its destination as one
atomic selection update. Light-only views keep the fallback labels when Dark is
selected; no fake dark view is made. The shown status, the hidden-change marks
and the comparison eligibility of the effective views follow the Changes
screen controls in every delivery, with ready evidence applied only when its
entry path matches the selected preview. Controlled selection, comparison deep
links, and detail updates use that one decision; a deep link is honoured only
after it confirms eligibility, and every matching update recomputes it in
place.

`onSelectionChange` reports requested state changes. `onScreenNavigate` fires
once after a committed entry, snapshot or fragment transition, including
accepted frame links and Back/Forward; it is observational, not a second
router. Unknown frame-link behaviour for standalone, uncontrolled, and
controlled hosts is owned by the
[navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).
Instance hover and click report scoped keys and frame-relative boxes of the
latest measurement, as the [wire protocol](./mokly-frame-probe-wire.md) says;
hover exit uses null and empty boxes, clicks always have an instance. Flow
events identify the owning use case and step without changing the screen's
key. Titles and props come from the index and the detail, never from
cross-origin DOM messages. Automatic inspection requires a frame's own ready,
bounded usage from the detail. A frame whose usage is unavailable emits no
pointer inspection events. A click in that frame does what the
[click rules of the selected tab](./mokly-viewer-selection-canvas.md#clicks-by-tab)
say. Every current, visible frame with ready usage can
emit authenticated hover and click events. A click leaves an idle highlight
intact and ends inspection only while a pick is active. A detail update
refreshes the usage of mounted frames without reloading a frame whose
`documentKey` in the refreshed details is unchanged. Inspection ownership, evidence invalidation,
multi-frame highlighting, marker positioning and boundary refreshes belong to
the [marker contract](./mokly-viewer-markers.md).

Hover names the instance that a click at the same point would report. In
every tab, a frame with an active instance pick reports only the pickable
keys, for hover and for click. In Inspect, a frame with an
instance highlight reports only the highlighted keys. In the Browse tab, every
highlight only draws its masks and its labels. It leaves the frames in mode
`off` of the [frame adapter](./mokly-frame-adapter.md#public-interface), so
the page's links follow, and hover and click report any instance. A frame
without an instance highlight or an instance pick reports any instance, also
while an
[element highlight or an element pick](./mokly-viewer-element-host-features.md)
is active. When reportable instances nest under the pointer, the innermost one
wins, for hover and for click. Decision: hover reports only the highlighted or
pickable keys, like click, not every instance under the pointer, because hover
then matches click in every frame mode.

Decision by Cal on 2026-12-03: in the Browse tab, every highlight only draws,
as an element highlight does, because the Browse tab then keeps the page's
links with no frame change. A frame mode that keeps the links but limits hover
and click was rejected, because it adds a frame change and a wire value. A
host highlight that shows only in Inspect was rejected, because a
full page load opens the Browse tab, where the reader would not see it.

Inside the shell, the right panel's selected tab decides what a click on a
frame does, under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) contract.

`highlightInstance`, `highlightInstances` and `scrollToInstance` operate on
exact current views and reject missing or unavailable instances without
navigation or replacement guessing; null and empty arguments clear.
`startPick` starts only on an inspectable Current view, emits `onPickStart`
after activation, and reuses the inspection visuals. A frame mounts while the
detail of its entry loads, and its usage is pending until the detail arrives.
A pick that starts in that time waits until each shown frame that did not fail
has its usage. The pick holds its inspection claim from its call on, so a
cancel or another inspection owner also ends it during the wait, and the
end clears an earlier highlight. A pick that fails before `onPickStart` keeps
[that highlight](#frame-modes). A pick that starts while a switch waits for
a [deployment check](./mokly-shell-fences.md#fetch-and-fences) waits for the frames of the
destination. After another deployment replaced the catalogue, it does not
wait, and a pick with no usable frame fails at once, also while a frame
still loads its page. The first usage of a frame is not an evidence change, so it
ends no pick. The first accepted
instance click emits `onInstanceClick`, ends pick, then emits
`onPickEnd({ reason: "selected", instance })`. Cancel, Escape, navigation,
source replacement, evidence invalidation, another inspection owner and errors
end an active pick exactly once with their reason; `cancelPick` is idempotent,
and pick emits no selection callback unless selection actually changes. A host
highlight of either target, a call that clears included, or
[Highlight components](./mokly-component-explorer.md#highlight-components), is
another inspection owner: it ends an active pick of either target once with
`cancelled` when it takes over, during its call and before its promise
settles, also when that call rejects later. A host highlight that rejects
before it takes over keeps the pick. Decision: the end comes when the other
owner takes over, not when its promise settles, because the host would
otherwise see its highlight while its pick is still active. The viewer's own
restore of a pick after a usage update is not another inspection owner. No
pick button exists in the standalone shell. Concurrent `startPick` calls share
one activation and one start event; cancelling a pending activation, also by
another inspection owner, rejects its promise with `disposed`, and only an
activated pick emits an end event. Starting pick focuses the viewer so
keyboard cancellation stays scoped. Any actual frame replacement, including
viewport, effective scheme, entry or fragment changes, ends active picking
exactly once with `navigation`, cancels pending activation and clears
inspection masks, labels and selection. On a variant set, a cleared instance
leaves its frame selected, under
[Selected Instance](./mokly-viewer-selection-presentation.md#selected-instance).
A frame of an active pick that leaves without a replacement, such as at a load
of a page outside the catalogue, also ends the pick once with `navigation`, for
both targets.
Changes that preserve the mounted views do not end picking. A live adoption
or rendered prop edit can replace a frame. The same frame replacement rule
applies, except that a prop edit
[keeps the selected instance](./mokly-viewer-selection-presentation.md#selected-instance). See [live controls](./mokly-component-controls.md#rendering-boundary).
Public operations keep the complete `InstanceRef`
scope. Late asynchronous work is fenced by request and frame generation;
obsolete promises reject with `disposed` and cannot affect replacement
presentation or events. Async failures reject the handle promise and emit one
product-safe `onError` without private paths. Unmount cancels without later
callbacks, user callback exceptions are not reclassified as viewer errors, and
during teardown every frame and runtime cleanup runs even when a host callback
throws, after which the original exception is rethrown unchanged.

`onPickEnd` runs after the viewer's work that ended the pick, at the latest in
the next microtask, and before `onError` for the failure that ended it. A
value that it throws stops no work of the viewer and changes no promise of a
handle call. The value reaches the page unchanged, as an uncaught error.
`cancelPick` throws it to its caller instead, after the pick ended, and a
teardown, a change of the source included, rethrows it as above. `select`
throws a value of `onSelectionChange` to its caller unchanged, and the viewer
keeps the selection.

## Frame Modes

A highlight or a pick of either target, a clear included, takes the frames
over in one step. The viewer first clears each frame that the operation does
not name or whose mode it changes, and then gives the named frames their mode.
It waits for the frames that the operation names, and for each frame whose
earlier highlight or pick it replaces, so no hover or click works in two modes
at once. A hidden frame whose earlier operation ended, and every other frame,
holds nothing up, and its failure is ignored.

An operation that fails before it shows, also because of new usage of its own
frames, removes what it applied. The frames and the inspection go back to the
highlight that showed before it, of a host or of Highlight components. That
highlight clears instead when one of its instances is gone, when a frame
refuses its mode, or when a shown frame keeps a mode of the failed operation.
A pick replaces it at `onPickStart`. The masks and the labels of a highlight
show only while it holds the inspection or can come back to it, so Highlight
components that takes over draws alone. Decision: a frame that refuses a clear
fails the operation, because its old mode still takes clicks.

## Related Docs

- [Embeddable viewer](./mokly-viewer.md)
- [Viewer shell tree and state](./mokly-viewer-shell-state.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Active catalogue visibility](./mokly-viewer-catalogue-visibility.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Shell delivery and read model routes](./mokly-shell-delivery.md)
- [Catalogue navigation](./mokly-navigation.md)
