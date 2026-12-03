/**
 * The Layers artboards of the Canvas viewer family: Inspect with the Layers
 * tree at its default depth, an element selected with its path open and a
 * row under the pointer, slot content selected, a frame without element
 * details, and the phone's Inspect sheet. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them. Each key
 * starts with `layers`, so no key of another state kind replaces one.
 */
export const LAYERS_PAGES = {
  layersDefault: "design/canvas/layers/default",
  layersElement: "design/canvas/layers/element",
  layersHover: "design/canvas/layers/element/hover",
  layersSlot: "design/canvas/layers/slot",
  layersComponents: "design/canvas/layers/components",
  layersSheet: "design/canvas/layers/sheet",
} as const;

export type LayersDestination =
  (typeof LAYERS_PAGES)[keyof typeof LAYERS_PAGES];
