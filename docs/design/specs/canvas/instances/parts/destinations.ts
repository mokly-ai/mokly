/**
 * The artboards of the Canvas viewer family that edit the props of a
 * component in place, on the page that renders it.
 * `../../parts/destinations.ts` spreads them into `CANVAS_PAGES`, so Canvas
 * links reach them.
 */
export const INSTANCE_PAGES = {
  instanceEdited: "app/viewer/instances/editing",
  instancesEdited: "app/viewer/instances/editing/several",
  instanceReset: "app/viewer/instances/editing/reset",
} as const;

export type InstanceDestination =
  (typeof INSTANCE_PAGES)[keyof typeof INSTANCE_PAGES];
