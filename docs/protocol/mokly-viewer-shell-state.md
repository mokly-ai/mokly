# Viewer Shell Tree And State

This continues the [viewer selection contract](./mokly-viewer-selection.md)
with the one shell tree and the state that a mounted viewer keeps.

## Shell Tree And State

The shell is one React component tree that renders only in the browser:
`MoklyViewer` in React hosts, and the `./browser` entry in the stub that Serve
and `build` deliver. There are no runtime-owned islands, no string-rendered
markup injected into the tree, and no second implementation of any shell
interaction. Route content renders from the validated index and the route's
details; navigation never fetches shell HTML. Controlled props and
handle methods update shell state. The bundle reads the stored appearance,
disclosure, navigation-width, and panel-width preferences before its first render, so no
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
  navigation names the kept viewport, and a
  change on the shown entry, by a toggle of the
  [Frames filter](./mokly-shell-canvas-stage.md#frames-filter) or a pick of
  the compact frame picker, replaces the query of the current history entry.
  Decision: the address names the viewport, not the shell's memory alone, so
  a copied address opens the shown viewport.
- **Panel** is the right panel's selected tab: Browse, Inspect, or Changes, as
  the [inspector design](./mokly-component-inspector-design.md#right-panel)
  gives them, or one of the [host tabs](./mokly-viewer-api.md#host-tab) that a
  host adds. A full page load selects the Browse tab, or Inspect when its
  route names an instance, or Changes when it honours a comparison intent of
  the [Changes screen controls](./mokly-changes-controls.md#screen-controls).
  In-shell navigation selects Changes when the destination honours a
  comparison intent, and Inspect when the destination's route names an
  instance. Otherwise it keeps the selected tab when the destination has that
  tab. When the destination does not have the kept tab, navigation selects
  the Browse tab. The inspector design records the decisions of these rules.
  The tab is shell state: no field of the public selection and no address
  query names it. A host names any tab, Browse, Inspect, Changes, or one of
  its own, through `panelTab`, hears it through `onPanelTabChange`, and adds
  its own tabs, under the [host tab](./mokly-viewer-api.md#host-tab) rules.
  The rules above do not change a tab that the host names, and they move the
  tab of a host that names none. Decision 2800 A, by Cal on 2026-12-10: a
  host names the tab through `panelTab` and adds its own tabs, so a control
  of the host opens the panel on any tab, not `panelTab` for one host tab
  alone, nor no prop for the tab. Decision by Cal on 2026-12-03: no address
  query sets the first tab, so the tab stays out of the address. A host pick
  needs no tab, because it takes the click in every tab.
- **Disclosure** covers navigation groups, navigation split width, the
  right panel's width, the
  [split of Inspect](./mokly-viewer-layers-layout.md#place-and-size) between the
  Layers tree and the details, and the compact sheets. Group storage and
  reconciliation follow the
  [disclosure persistence contract](./mokly-disclosure-persistence.md).
  A standalone shell stores each chosen width and split for its origin. An
  embedded viewer never accesses browser storage and keeps each choice while
  it is mounted. The sheets and the tag
  picker panel reset on a full page load.
- **Scroll** of comparison-document regions and the Scroll together choice
  follow their [scrolling contracts](./mokly-comparison-scrolling.md).
- **Workspace** state (props under edit, the chosen tab of Selection, the open
  rows of Layers, the canvas selection and its box model, active pick, highlight scope) lives with
  the mounted view and is discarded on route change. A source change keeps
  prop edits, including when stored screens change to live screens.
- **Data** is the installed index and the details the shell holds for the
  page's lifetime. The standalone Serve shell and a viewer with live delivery
  adopt each publication. For other sources, the React host supplies newer
  data by replacing `index`. [Serve update rules](./mokly-shell-delivery.md#updates-in-serve)

A source change (index object identity, URL value, object base origin,
live source origin, or `detail` function identity) or an adapter change keeps
the shell tree and its state. Until the candidate installs, the old source
and its active pick stay. An install cancels stale loads, picks and frame
sessions. A selection that the
new index does not hold keeps the shell, which shows the item as not found,
in place of the unavailable state of the whole viewer. Decision: one store across
a change of source, so that the tab, the sheet and the prop edits stay when a
host changes stored screens to live screens. Selection changes do not remount
it.

If the [detail fences](./mokly-shell-fences.md#fetch-and-fences) find a
matching newer index and detail, or another deployment, the viewer reads the
candidate's index again and prepares the route one more time. It does not
reload the index after a transport failure or a rejected file.

A live candidate with
[`liveStart`](./mokly-viewer-live.md#live-start-over-a-stored-source)
keeps the old source and its active pick if preparation fails. The host
gets `failed` with `retained: true` and can offer `Try again` in Props.
For any other candidate, if the index loads but a route detail read fails in
transport, the viewer installs the index without details and keeps the shell.
The shell reads the route details. If that read fails, the route shows its
own failure state with `Try again`, as on navigation. An index failure or a
rejected detail shows the catalogue failure state with `Try again`.
A version failure follows the
[version rule](./mokly-viewer-namespace.md#compatibility-failure).

Cleanup tolerates React effect setup and cleanup replay with no duplicate
listeners or requests. The
[rendering boundary](./mokly-component-controls.md#rendering-boundary) defines
when Props is editable and where the render token can go.

## Related Docs

- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Embeddable viewer](./mokly-viewer.md)
- [Shell destination queries](./mokly-shell-destinations.md)
- [Shell delivery and read model routes](./mokly-shell-delivery.md)
- [Navigation disclosure persistence](./mokly-disclosure-persistence.md)
- [Component inspector design](./mokly-component-inspector-design.md)
