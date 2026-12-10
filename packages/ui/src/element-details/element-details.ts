/**
 * The lines that say why the element details of the frame that Inspect lists
 * are not ready. The head of the Layers tree and the Selection section show
 * the same line, so both take it from here.
 */

/**
 * Why the element details of the frame that Inspect lists are not ready:
 * they load, or the frame has none.
 */
export type ElementDetailsStatus = "loading" | "unavailable";

/** The line of each status of the listed frame's element details. */
export const ELEMENT_DETAILS_LINES = {
  loading: "Loading element details…",
  unavailable: "Element details aren’t available for this frame.",
} as const satisfies Record<ElementDetailsStatus, string>;
