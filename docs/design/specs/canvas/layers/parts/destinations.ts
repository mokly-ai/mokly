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
  layersDefault: "app/viewer/layers/default",
  layersDefaultClosed: "app/viewer/layers/default/closed",
  layersHighlight: "app/viewer/layers/default/highlight",
  layersNested: "app/viewer/layers/default/highlight-nested",
  layersNestedClosed: "app/viewer/layers/default/highlight-nested-closed",
  layersLoading: "app/viewer/layers/default/loading",
  layersLoadingSelected: "app/viewer/layers/default/loading-selected",
  layersElement: "app/viewer/layers/element",
  layersHover: "app/viewer/layers/element/hover",
  layersSlot: "app/viewer/layers/slot",
  layersComponents: "app/viewer/layers/components",
  layersSheet: "app/viewer/layers/sheet",
} as const;

export type LayersDestination =
  (typeof LAYERS_PAGES)[keyof typeof LAYERS_PAGES];
