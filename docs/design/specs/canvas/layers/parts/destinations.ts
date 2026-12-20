/**
 * The Layers artboards of the Canvas viewer family: Inspect with the Layers
 * tree at its default depth, with the phone's sheet open or closed, with
 * Highlight components on and with a nested Action selected under it, with
 * the phone's sheet open or closed, while the element details load with
 * nothing or an Action selected, an element
 * selected with its path open and a
 * row under the pointer, slot content selected, a frame without element
 * details, and the phone's Inspect sheet. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them. Each key
 * starts with `layers`, so no key of another state kind replaces one.
 */
export const LAYERS_PAGES = {
  layersDefault: "viewer-design/canvas/layers/default",
  layersDefaultClosed: "viewer-design/canvas/layers/default/closed",
  layersHighlight: "viewer-design/canvas/layers/default/highlight",
  layersNested: "viewer-design/canvas/layers/default/highlight-nested",
  layersNestedClosed:
    "viewer-design/canvas/layers/default/highlight-nested-closed",
  layersLoading: "viewer-design/canvas/layers/default/loading",
  layersLoadingSelected: "viewer-design/canvas/layers/default/loading-selected",
  layersElement: "viewer-design/canvas/layers/element",
  layersHover: "viewer-design/canvas/layers/element/hover",
  layersSlot: "viewer-design/canvas/layers/slot",
  layersComponents: "viewer-design/canvas/layers/components",
  layersSheet: "viewer-design/canvas/layers/sheet",
} as const;

export type LayersDestination =
  (typeof LAYERS_PAGES)[keyof typeof LAYERS_PAGES];
