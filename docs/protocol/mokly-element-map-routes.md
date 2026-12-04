# Element Map Routes

Status: The viewer derives no map address yet, and a control render keeps no map file at its path in its preview bundle yet. [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the map paths and that file.

This page gives the path of each [element map](./mokly-element-map.md) and the
routes that deliver the map.

The map of a view is `mokly-viewer/elements/<document key>.json`, where
`<document key>` is the view's `documentKey` in the catalogue index. The
viewer derives the address from the index, so neither the index nor the
entry details carry a map field.

Decision: one file for each document key, not a field of the entry detail. A
detail loads at each navigation, and the viewer needs a map only for element
work. The detail format and its readers then stay as they are.

Serve answers the route for the document key of each screen and component
view of the current index. It renders the view on request, as a request for
its document does under the
[on-demand contract](./mokly-on-demand.md#foreground-documents), and a failed
render answers 500. Any other key, and a view without a map, answers 404. The
answer follows the JSON route rules of the
[shell delivery contract](./mokly-shell-delivery.md#routes), with
`Cache-Control: no-store`, as the index and the details have.

`build` writes the map of each current screen and component view that has
one, at the same path below the output directory. Removed entries and
comparison generations hold no map. `publish` uploads the maps with the other
files of the output.

A control render keeps the map of its temporary document as a file of its
preview bundle, and its response carries no map. The map of a control render
is `mokly-viewer/components/renders/<render id>/elements.json`, where
`<render id>` is the `renderId` of the render's response. The viewer reads
that file as [the frame's map](./mokly-element-map.md#reads) of the preview's
frame. The
[component controls contract](./mokly-component-controls.md#rendering-boundary)
owns the details of this delivery.

## Related Docs

- [Element map](./mokly-element-map.md)
- [Shell delivery and read model routes](./mokly-shell-delivery.md)
- [On-demand Serve](./mokly-on-demand.md)
- [Component controls](./mokly-component-controls.md)
- [Path-derived artifact paths](./mokly-artifact-paths.md)
