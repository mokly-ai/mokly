# Core concepts

This page belongs to the [`@mokly/viewer` README](../../README.md). It explains how the viewer reads a catalogue, what a selection holds, and how a host connects to the viewer.

## Catalogue sources

`MoklyViewer` reads the catalogue index, read model v10, and one entry detail
v4 per entry. Each index record carries the detail's content `detailId`. See
the [shell delivery contract](../../../../docs/protocol/mokly-shell-delivery.md).

| Prop     | Accepts                                                 | Rule                                                                                |
| -------- | ------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `index`  | An absolute HTTP(S) `string` or `URL`                   | The viewer fetches the index; the final response URL sets the catalogue origin root |
| `index`  | A `CatalogueReadModel` object                           | Requires `baseUrl`, the origin root of the catalogue files                          |
| `detail` | `(entryPath, snapshotId?) => detail, URL, or a promise` | Called once per entry the viewer does not hold; a URL must be on the origin root    |

The viewer checks the format version of the index and of each detail before it
reads a field. It does not check their other content, so supply the files that
Mokly wrote, unchanged. A document that the viewer cannot render, an entry
detail included, replaces the whole catalogue with its failure state and Try
again, and `onError` reports it with code `catalogue`. An
embedded viewer checks `mokly-viewer/deployment.json` only when its index came
from a URL. It checks with each detail request of an in-shell navigation and
before a comparison or removed-entry request. An object index does not request
the file. The standalone shell keeps the same check for static catalogues. A
missing or unreadable file changes nothing. It
fetches a URL with a plain GET, `credentials: "omit"`, and no custom header, and
it rejects a redirect outside the origin. When another deployment replaces the
files, the viewer emits one `onError` and keeps its state. A React host
supplies newer data by replacing `index`. The
[viewer contract](../../../../docs/protocol/mokly-viewer.md#package-and-props)
defines which details the viewer accepts and how it recovers from a revision
mismatch.

Keep the `index` object, the URL value, the `detail` function, and the frame
adapter identities stable while the viewer is mounted. Replacing one remounts
the viewer and cancels pending work.

You can replace `transport` without remounting the viewer. The viewer keeps
its state and accepted documents. Each later read uses the current transport.

An element map lists the elements of a view. The viewer reads maps for element
features. If you supply `transport`, the viewer sends each map read to it with
kind `element-map`. See the
[element map read rules](../../../../docs/protocol/mokly-element-map.md#reads).

## Selection

`screenPath` names one catalogue entry by its path, such as
`checkout/overview`: a screen, page, document, use case, component, or a
variant of a screen or component. A variant's path is its parent's path plus
its slug, so there is no separate variant field. The component page's variant
bar navigates between the parent's own entry and its variant entries, and
controlled hosts receive ordinary `screenPath` proposals. `null` selects home.
The shell URL of every entry is `/view/<path>/`; `viewHref(path)` from
`@mokly/viewer/data` builds it.

Use `defaultSelection` for an uncontrolled viewer:

```tsx
<MoklyViewer
  index={indexUrl}
  detail={detail}
  defaultSelection={{ screenPath: "checkout/overview", viewport: "desktop" }}
/>
```

Use `selection` with `onSelectionChange` when application state owns the active
entry and filters:

```tsx
import { useState } from "react";
import {
  MoklyViewer,
  type MoklyViewerProps,
  type ViewerSelection,
} from "@mokly/viewer";

interface ControlledCatalogueProps {
  indexUrl: string;
  detail: MoklyViewerProps["detail"];
}

export function ControlledCatalogue({
  indexUrl,
  detail,
}: ControlledCatalogueProps) {
  const [selection, setSelection] = useState<ViewerSelection>({
    screenPath: null,
    view: "all",
    viewport: "both",
    colorScheme: "light",
    search: "",
    tags: [],
  });

  return (
    <MoklyViewer
      index={indexUrl}
      detail={detail}
      selection={selection}
      onSelectionChange={setSelection}
    />
  );
}
```

Controlled changes are proposals until the host passes the new selection back.
Do not provide `defaultSelection` in controlled mode. Remount the viewer to
change modes.

`view` selects the All or Changes catalogue filter, not a comparison mode.
`viewport`, `colorScheme`, `search`, and `tags` complete the selection. A view
that has only a Light render keeps the Dark selection and shows the Light-only
label; status, change marks, and comparisons use the effective Light view.

A removed entry of any kind can publish an opaque `snapshotId` beside its
record. Supply it with `screenPath` to select that exact historical record. A
path-only selection normalizes to the published identity, and an unknown or
stale identity renders unavailable. The viewer carries the id through
controlled proposals and navigation events. A removed screen shows its
read-only version from the base commit, with no picking, inspection, or
comparison action.

The right panel shows the workspace of the entry detail in every delivery:
Used by, Affected screens, related changed components, and input changes with
Before and Current props. While Changes is ready, it also lists the rule and
resource evidence of the selected view.
A current component variant reads its Used by and Affected lists from its
parent's detail.

## Host integration

The viewer owns catalogue presentation, navigation, comparison, and inspection.
The host owns the surrounding product experience and connects it through:

- **Slots** — add React content to the top bar, the navigation rail, the
  Changes tab, a tab of your own in the right panel, a side panel, the preview
  stage overlay, or the catalogue home.
- **Events** — observe selection, the right panel's tab, screen navigation,
  hover and click with instance and element references, picking, marker
  visibility, and safe viewer errors.
- **Markers** — place host-owned React content on an exact `InstanceRef` or
  `ElementRef`. The host owns the comment data and interaction.
- **Imperative methods** — select entries, highlight or scroll to instances and
  elements, and start or cancel an instance or element pick.

Slot children are ordinary host-owned React nodes. The viewer does not inspect
their DOM or event handlers, and updating a slot does not reset selection or
frame sessions.

## Component instance references

`onInstanceHover` and `onInstanceClick` receive an `InstanceEvent` with
`frame: { entryPath, stepIndex? }`. Its `instance` field is an `InstanceRef`
or `null`. The click callback always receives an instance. The `element`
field is the reference of the element under the pointer. It is `null` when
the frame names no element. Use `startPick("element")` to get an element
outside every component.

With either callback, the viewer reads the map and runs the runtime check for
each shown frame that supports element details. This applies in every tab.
The runtime check compares the frame's element count and tag checksum with the
map. See the
[element event rules](../../../../docs/protocol/mokly-viewer-element-host-features.md#events).

An `InstanceRef` names a stable component key in a screen, component variant,
or flow step, for a viewport and colour scheme. Persist that value to reconnect
external data such as a review comment. `resolveInstance` compares a saved
`ComponentInstanceRecord` with the record of the same key in a newer catalogue
and returns `"present"`, `"moved"`, or `"missing"`, without fetching preview
evidence.

`InstanceRef.screenPath` is the owning entry's path, also for a component
variant; the shape has no `variantId`. `onScreenNavigate` reports
`{ screenPath, snapshotId?, fragment?, navigation? }`, with no route or variant
id. `snapshotId` is present when the removed record publishes an opaque
identity, under the
[viewer contract](../../../../docs/protocol/mokly-viewer.md#package-and-props).

Served and built documents keep the `mokly-instance` and `mokly-slot` comment
markers of every region the core composed. The frame probe resolves instance
regions in the live page from them.

## Element references

An `ElementRef` names one element in a saved view. It carries the same scope
fields as `InstanceRef`. These fields identify the entry, flow step when
present, viewport, and colour scheme. The `documentKey` comes from the
catalogue index. The `element` is the number in the map for that key. See the
[element reference contract](../../../../docs/protocol/mokly-element-references.md#element-reference).

The viewer accepts the reference only on a mounted Current frame with the same
scope and document key. When there is no match, a marker reports `unavailable`.
A highlight or scroll rejects with `missing-instance`.

To follow a reference across builds, align the old and new element maps in
your host. Pass a new reference with the later build's document key and
element number. See
[Following a reference](../../../../docs/protocol/mokly-element-references.md#following-a-reference).

## Markers

A marker takes a unique `id`, React `content`, and either an `instance` or an
`element` reference. The viewer positions the marker container over the union
of the target's visible boxes. It owns that geometry. The container has
`pointer-events: none`. Give an interactive child its own `pointer-events`
style.

`onMarkerChange` reports a state for each marker. For an element marker, the
states are as follows.

- `visible` when at least one box of the element stays visible after clipping.
- `hidden` when the element matches and no box stays visible.
- `unavailable` when the viewer cannot match the reference, use the map, pass
  the runtime check, or measure the element.

See the [marker contract](../../../../docs/protocol/mokly-viewer-markers.md)
and the [element marker rules](../../../../docs/protocol/mokly-viewer-element-host-features.md#markers-highlights-and-scroll).

## Live controls

Entry detail v4 supplies control declaration order. The Props tab follows it
for editable fields and saved values. Saved props remain visible while the
detail loads.

Saved props must satisfy their schema. A saved value outside its narrower
editing bounds remains visible. The build reports a warning, while live edits
must satisfy the complete merged props and control bounds.

Every screen and component is a render over props, and the Props tab of the
inspector derives its controls from the entry's prop schema. In `mokly serve`,
the standalone shell edits props temporarily through the render capability of
the live descriptor, and it follows the event stream of publications. An
embedded `MoklyViewer` and the static output of `mokly build` have no live
capability: their controls are read-only, they show the saved props, and they
open no event stream. A temporary edit never enters the index, a detail, a URL,
or browser storage. The
[controls contract](../../../../docs/protocol/mokly-component-controls.md#rendering-boundary)
owns the boundary.
