# Shell Design Inventory

## Inventory

The design screens are entries of the
[design mockups](./repository-layout.md#mockup-catalogues), rendered as each
entry's path-derived `index.<viewport>.html` views under the
[artifact path contract](./mokly-artifact-paths.md). The design mockups keep
one Canvas family of designs of the Browse shell, under the
[shell design contract](./mokly-shell-design.md#design-mockups). The
[Canvas design inventory](./mokly-shell-canvas-inventory.md), the
[presence inventory](./mokly-shell-canvas-inventory-presence.md), the
[keyboard shortcuts inventory](./mokly-shell-canvas-inventory-keys.md), the
[loading, search and evidence inventory](./mokly-shell-canvas-inventory-states.md)
and the [component design inventory](./mokly-component-design-inventory.md)
list that family. Together the pages define the complete set of Mokly shell
design screens and match the `app/viewer` entries of the catalogue index. A
destination without a standalone screen stays in its feature contract.

## Schemes And Views

Every Canvas screen renders in both schemes, under the Canvas
[family rules](./mokly-shell-canvas-inventory.md#family-rules). The outer
viewer shows both renders of an entry under the
[preview scheme rules](./mokly-shell-preview-scheme.md#color-scheme).

Every artboard that draws a top bar draws exactly one scheme control in it,
the depicted Appearance selector, because the standalone shell always offers
that setting. The selector names the scheme its file was rendered for.

Every screen renders one mobile and one desktop view. Mockup implementation
notes live in entry descriptions and related docs — never inside
the rendered screen area.

Navigation inside these design artboards uses native `MockLink` anchors. The
[design mockup links contract](./mokly-design-links.md) defines canonical
destinations and the boundary between linked states and local runtime
controls. Those links are mockup navigation, separate from the outer shell
that the [shell design contract](./mokly-shell-design.md) describes.

## Loading State Retries

Runtime transitions reach some Canvas states that no depicted control opens:
the startup and entry states of `app/viewer/loading`, the loading states
of Props and Used by and the preparation state of Props, the loading states of
the document `app/viewer/stage/document` and the use case
`app/viewer/flows/tour`, and the loading states of the Browse tab on the
three removed outcomes, each with its failed variant, the pending screen
inspection on Inspect and on the Browse tab,
`app/viewer/components/inspection` and
`app/viewer/components/inspection/browse`, the loading of element details
on Inspect, `app/viewer/layers/default/loading`, and three Props states,
`app/viewer/props/read-only/no-props`,
`app/viewer/props/states/expired` and
`app/viewer/props/states/invalid-together`. Catalogue navigation reaches
each of them. An artboard links to one only as a failure state's retry:

- Try again in `app/viewer/loading/catalogue/failed` and Reload in
  `app/viewer/loading/catalogue/version` open
  `app/viewer/loading/catalogue`.
- Try again in `app/viewer/loading/entry/failed` opens
  `app/viewer/loading/entry`.
- Try again in `app/viewer/loading/entry/component-failed` opens
  `app/viewer/loading/entry/component`.
- Try again in `app/viewer/props/preparing/failed` opens
  `app/viewer/props/preparing`.
- Try again in `app/viewer/props/loading/failed` opens
  `app/viewer/props/loading`.
- Try again in `app/viewer/components/usage/failed` opens
  `app/viewer/components/usage/loading`.
- Try again in `app/viewer/stage/document/failed` opens
  `app/viewer/stage/document/loading`.
- Try again in `app/viewer/flows/tour/failed` opens
  `app/viewer/flows/tour/loading`.
- The Try again of the stage and of the head in
  `app/viewer/outcomes/removed/inspect-unavailable`
  and `app/viewer/outcomes/removed-variant/inspect-unavailable` open the
  `inspect-loading` state of the same screen, which shows the same entry.
- Try again in `app/viewer/outcomes/removed-document/inspect-unavailable`
  opens `app/viewer/outcomes/removed-document/inspect-loading`. Its stage
  shows the previous version and holds no Try again.

Try again in `app/viewer/outcomes/removed/unavailable` and in
`app/viewer/outcomes/removed-document/unavailable` is a picture of
itself. It requests the same entry's previous version again, and no artboard
shows Archive or Style notes while their previous version loads again.

## Depicted Catalogue

The fixture catalogue these screens browse, the branches they depict, and their
transitions live in the [depicted design catalogue](./mokly-shell-design-catalogue.md).

## Related Docs

- [Canvas design inventory](./mokly-shell-canvas-inventory.md)
- [Canvas loading, search and evidence inventory](./mokly-shell-canvas-inventory-states.md)
- [Canvas presence inventory](./mokly-shell-canvas-inventory-presence.md)
- [Component design inventory](./mokly-component-design-inventory.md)
- [Depicted design catalogue](./mokly-shell-design-catalogue.md)
- [Shell design contract](./mokly-shell-design.md)
- [Design mockup links](./mokly-design-links.md)
- [Removed previews](./mokly-removed-previews.md)
- [Viewer appearance mockups](./mokly-viewer-appearance-mockups.md)
