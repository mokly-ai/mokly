# Viewer Selection, Events And Shell State

Status: The right panel has no Browse tab and no split of Inspect yet, and an instance highlight limits hover and click in every tab. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab, the tab rules of a page load and of a navigation, and the highlight rule of the Browse tab. [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) adds the split of Inspect between the Layers tree and the details. A cleanup error of host slot or marker content that a teardown removes can still become a catalogue error, until the [host content cleanup item](../../plans/follow-ups/host-content-cleanup-errors.md) moves host content above the catalogue catcher.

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
by `defaultSelection`. `selection` supplies the complete controlled state;
when present, require `onSelectionChange` and do not also accept
`defaultSelection`. A user action or imperative `select` merges a partial
update into current state, validates it and emits a complete next state only
if changed. Controlled changes stay proposals until the host supplies them
back; incoming props do not echo an event. Uncontrolled mode commits the next
state itself. Invalid selection props, including invalid snapshots, render an
unavailable state and emit one selection error; invalid imperative selections
reject without committing. A partial selection that explicitly supplies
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
entry under Changes, including a parent whose variants changed. With Changes
active, a link from outside a changed entry to a changed destination proposes
the destination and its first changed view's axes together
under the [Changes screen controls](./mokly-changes-controls.md#screen-controls),
unless the link carries a valid explicit axis under the shell destination
contract. Sticky axes otherwise survive shell links, imperative `select`
calls and supplied selection props.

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
`documentKey` is unchanged. Inspection ownership, evidence invalidation,
multi-frame highlighting, marker positioning and boundary refreshes belong to
the [marker contract](./mokly-viewer-markers.md).

Hover names the instance that a click at the same point would report. In
every tab, a frame with an active instance pick reports only the pickable
keys, for hover and for click. In Inspect and Changes, a frame with an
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
host highlight that shows only in Inspect and Changes was rejected, because a
full page load opens the Browse tab, where the reader would not see it.

Inside the shell, the right panel's selected tab decides what a click on a
frame does, under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) contract.

`highlightInstance`, `highlightInstances` and `scrollToInstance` operate on
exact current views and reject missing or unavailable instances without
navigation or replacement guessing; null and empty arguments clear.
`startPick` starts only on an inspectable Current view, emits `onPickStart`
after activation, and reuses the inspection visuals. The first accepted
instance click emits `onInstanceClick`, ends pick, then emits
`onPickEnd({ reason: "selected", instance })`. Cancel, Escape, navigation,
source replacement, evidence invalidation and errors end an active pick
exactly once with their reason; `cancelPick` is idempotent, and pick emits no
selection callback unless selection actually changes. No pick button exists
in the standalone shell. Concurrent `startPick` calls share one activation
and one start event; cancelling a pending activation rejects its promise, and
only an activated pick emits an end event. Starting pick focuses the viewer so
keyboard cancellation stays scoped. Any actual frame replacement, including
viewport, effective scheme, entry or fragment changes, ends active picking
exactly once with `navigation`, cancels pending activation and clears
inspection masks, labels and selection. On a variant set, a cleared instance
leaves its frame selected, under
[Selected Instance](./mokly-viewer-selection-presentation.md#selected-instance).
Changes that preserve the mounted
views do not end picking. Public operations keep the complete `InstanceRef`
scope. Late asynchronous work is fenced by request and frame generation;
obsolete promises reject with `disposed` and cannot affect replacement
presentation or events. Async failures reject the handle promise and emit one
product-safe `onError` without private paths. Unmount cancels without later
callbacks, user callback exceptions are not reclassified as viewer errors, and
during teardown every frame and runtime cleanup runs even when a host callback
throws, after which the original exception is rethrown unchanged.

## Shell Tree And State

The shell is one React component tree that renders only in the browser:
`MoklyViewer` in React hosts, and the `./browser` entry in the stub that Serve
and `build` deliver. There are no runtime-owned islands, no string-rendered
markup injected into the tree, and no second implementation of any shell
interaction. Route content renders from the validated index and the route's
details; navigation never fetches shell HTML. Controlled props and
handle methods update shell state. The bundle reads the stored appearance,
disclosure and navigation-width preferences before its first render, so no
pre-render script and no ownership handoff exists. Frames are static
documents in sandboxed iframes; the shell reaches inside only viewer-owned
removed-preview and [comparison-pane](./mokly-comparison-panes.md) `srcdoc`
documents, to install their guard and scrolling controller.

A mounted viewer keeps this shell state:

- **Route** is derived from the URL and is the only source of route truth:
  the entry, comparison selection and the validated `fragment` query.
  `/view/<path>/`, `/view/<path>`, and `/view/<path>/index.html` name the same
  path; the entry and its kind resolve through the index. The standalone shell owns the document URL and history
  and normalises it to the canonical form; React hosts receive route changes
  through `onScreenNavigate` and own their own URL.
- **Selection** is the public `ViewerSelection`. The standalone shell keeps
  viewport, scheme and filters across in-shell navigation. Its address names
  a viewport other than Both as `viewport=mobile` or `viewport=desktop`, and
  an address without `viewport` shows Both: each destination address of a
  navigation, the Changes landing's included, names the kept viewport, and a
  change on the shown entry, by a toggle of the
  [Frames filter](./mokly-shell-canvas-stage.md#frames-filter) or a pick of
  the compact frame picker, replaces the query of the current history entry.
  Decision: the address names the viewport, not the shell's memory alone, so
  a copied address opens the shown viewport.
- **Panel** is the right panel's selected tab: Browse, Inspect, or Changes, as
  the [inspector design](./mokly-component-inspector-design.md#right-panel)
  gives them. A full page load selects the Browse tab, or Inspect when its
  route names an instance, or Changes when it honours a comparison intent of
  the [Changes screen controls](./mokly-changes-controls.md#screen-controls).
  In-shell navigation selects Changes when the destination honours a
  comparison intent, and Inspect when the destination's route names an
  instance. Otherwise it keeps the selected tab when the destination has that
  tab. When the destination does not have the kept tab, navigation selects
  the Browse tab. The inspector design records the decisions of these rules.
  The tab is shell state: no field of the public selection, no address query,
  no prop, and no event names it. Decision by Cal on 2026-12-03: no viewer
  prop and no address query sets the first tab, so the tab stays out of every
  public input. A host needs no tab, because a host pick takes the click in
  every tab.
- **Disclosure** covers navigation groups, navigation split width, the
  [split of Inspect](./mokly-viewer-layers-layout.md#place-and-size) between the
  Layers tree and the details, and the compact sheets. Group storage and
  reconciliation follow the
  [disclosure persistence contract](./mokly-disclosure-persistence.md).
  Both split choices persist per origin; the sheets and the tag picker panel
  reset on a full page load.
- **Scroll** of comparison-document regions and the Scroll together choice
  follow their [scrolling contracts](./mokly-comparison-scrolling.md).
- **Workspace** state (props under edit, the unfolded sections of Inspect, the
  canvas selection and its box model, active pick, highlight scope) lives with
  the mounted view and is discarded on route change or source replacement.
- **Data** is the installed index and the details the shell holds for the
  page's lifetime. In Serve the standalone shell adopts each publication under
  the [Serve update rules](./mokly-shell-delivery.md#updates-in-serve). A React
  host supplies newer data by replacing `index`.

A source change (index object identity, URL value, object base origin, or
`detail` function identity) or an adapter change remounts the shell tree,
cancelling stale loads, pick and frame sessions. Selection changes do not
remount it. Cleanup tolerates React effect setup and cleanup replay with no
duplicate listeners or requests. The standalone shell in Serve reads the
temporary-render capability from the live descriptor under the
[component controls contract](./mokly-component-controls.md#rendering-boundary); a static build has
no descriptor, and a React host has no live capability, so its controls are
read-only under the [controls contract](./mokly-component-controls.md).
Private tokens never enter the index or a detail.

## Related Docs

- [Embeddable viewer](./mokly-viewer.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Active catalogue visibility](./mokly-viewer-catalogue-visibility.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Shell delivery and read model routes](./mokly-shell-delivery.md)
- [Catalogue navigation](./mokly-navigation.md)
