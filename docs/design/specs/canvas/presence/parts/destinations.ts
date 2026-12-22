/**
 * The Presence artboards: other people's pointers, selections and readers on
 * the canvas of the Canvas viewer family. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them.
 */
export const PRESENCE_PAGES = {
  presence: "app/viewer/presence/cursors",
  presenceBetween: "app/viewer/presence/cursors/between",
  presenceMany: "app/viewer/presence/many",
} as const;
