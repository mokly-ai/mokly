/**
 * The element selection artboards of the Canvas viewer family: a plain
 * element selected on a frame, the outline of what the next click selects
 * inside the selected component and over a nested one,
 * the steps down a component in Inspect's Layers tree, and a frame whose
 * element details are not available. `../../parts/destinations.ts` spreads them
 * into `CANVAS_PAGES`, so Canvas links reach them.
 */
export const ELEMENT_PAGES = {
  elementSelected: "app/viewer/elements/selected",
  elementHover: "app/viewer/elements/hover",
  elementHoverNested: "app/viewer/elements/hover/nested",
  elementOutside: "app/viewer/elements/outside",
  elementOutsideInvoice: "app/viewer/elements/outside/invoice",
  elementPath: "app/viewer/elements/path",
  elementPathActions: "app/viewer/elements/path/actions",
  elementUnavailable: "app/viewer/elements/unavailable",
} as const;

export type ElementDestination =
  (typeof ELEMENT_PAGES)[keyof typeof ELEMENT_PAGES];
