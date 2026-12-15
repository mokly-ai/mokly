/**
 * The element selection artboards of the Canvas viewer family: a plain
 * element selected on a frame, the outline of what the next click selects
 * inside the selected component and over a nested one,
 * the steps down a component in Inspect's Layers tree, and a frame whose
 * element details are not available. `../../parts/destinations.ts` spreads them
 * into `CANVAS_PAGES`, so Canvas links reach them.
 */
export const ELEMENT_PAGES = {
  elementSelected: "design/canvas/elements/selected",
  elementHover: "design/canvas/elements/hover",
  elementHoverNested: "design/canvas/elements/hover/nested",
  elementOutside: "design/canvas/elements/outside",
  elementOutsideInvoice: "design/canvas/elements/outside/invoice",
  elementPath: "design/canvas/elements/path",
  elementPathActions: "design/canvas/elements/path/actions",
  elementUnavailable: "design/canvas/elements/unavailable",
} as const;

export type ElementDestination =
  (typeof ELEMENT_PAGES)[keyof typeof ELEMENT_PAGES];
