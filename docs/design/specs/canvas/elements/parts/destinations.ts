/**
 * The element selection artboards of the Canvas viewer family: a plain
 * element selected on a frame, the outline of what the next click selects
 * inside the selected component and over a nested one,
 * the steps down a component in Inspect's Layers tree, and a frame whose
 * element details are not available. `../../parts/destinations.ts` spreads them
 * into `CANVAS_PAGES`, so Canvas links reach them.
 */
export const ELEMENT_PAGES = {
  elementSelected: "viewer-design/canvas/elements/selected",
  elementHover: "viewer-design/canvas/elements/hover",
  elementHoverNested: "viewer-design/canvas/elements/hover/nested",
  elementOutside: "viewer-design/canvas/elements/outside",
  elementOutsideInvoice: "viewer-design/canvas/elements/outside/invoice",
  elementPath: "viewer-design/canvas/elements/path",
  elementPathActions: "viewer-design/canvas/elements/path/actions",
  elementUnavailable: "viewer-design/canvas/elements/unavailable",
} as const;

export type ElementDestination =
  (typeof ELEMENT_PAGES)[keyof typeof ELEMENT_PAGES];
