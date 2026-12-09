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
  gives them, or the [host tab](./mokly-viewer-api.md#host-tab) of a host
  that gives one. A full page load selects the Browse tab, or Inspect when its
  route names an instance, or Changes when it honours a comparison intent of
  the [Changes screen controls](./mokly-changes-controls.md#screen-controls).
  In-shell navigation selects Changes when the destination honours a
  comparison intent, and Inspect when the destination's route names an
  instance. Otherwise it keeps the selected tab when the destination has that
  tab. When the destination does not have the kept tab, navigation selects
  the Browse tab. The inspector design records the decisions of these rules.
  The tab is shell state: no field of the public selection and no address
  query names it. A host names it only through `panelTab` and hears it only
  through `onPanelTabChange`, under the
  [host tab](./mokly-viewer-api.md#host-tab) rules, and the rules above do not
  change a tab that the host names. Decision by Cal on 2026-12-03:
  no address query sets the first tab, so the tab stays out of the address.
  A host pick needs no tab, because it takes the click in every tab. The
  host tab's `panelTab` lets a control of the host open the panel on its
  tab.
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

- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Embeddable viewer](./mokly-viewer.md)
- [Shell destination queries](./mokly-shell-destinations.md)
- [Shell delivery and read model routes](./mokly-shell-delivery.md)
- [Navigation disclosure persistence](./mokly-disclosure-persistence.md)
- [Component inspector design](./mokly-component-inspector-design.md)
