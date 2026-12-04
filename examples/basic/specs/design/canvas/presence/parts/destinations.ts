/**
 * The Presence artboards: other people's pointers, selections and readers on
 * the canvas of the Canvas viewer family. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them.
 */
export const PRESENCE_PAGES = {
  presence: "design/canvas/presence/cursors",
  presenceBetween: "design/canvas/presence/cursors/between",
  presenceMany: "design/canvas/presence/many",
} as const;
