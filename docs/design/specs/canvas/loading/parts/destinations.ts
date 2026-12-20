/**
 * The Loading and recovery artboards of the Canvas viewer family. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them. Each key
 * starts with `loading`, so no key of another state kind replaces one.
 */
export const LOADING_PAGES = {
  loadingCatalogue: "viewer-design/canvas/loading/catalogue",
  loadingCatalogueFailed: "viewer-design/canvas/loading/catalogue/failed",
  loadingCatalogueVersion: "viewer-design/canvas/loading/catalogue/version",
  loadingEntry: "viewer-design/canvas/loading/entry",
  loadingEntryFailed: "viewer-design/canvas/loading/entry/failed",
  loadingEntryComponent: "viewer-design/canvas/loading/entry/component",
  loadingEntryComponentFailed:
    "viewer-design/canvas/loading/entry/component-failed",
  loadingChanges: "viewer-design/canvas/loading/changes",
  loadingChangesPreparing: "viewer-design/canvas/loading/changes/preparing",
  loadingChangesUnavailable: "viewer-design/canvas/loading/changes/unavailable",
  loadingChangesEmpty: "viewer-design/canvas/loading/changes/empty",
  loadingChangesWithout: "viewer-design/canvas/loading/changes/without-changes",
  loadingMissing: "viewer-design/canvas/loading/missing",
} as const;

export type LoadingDestination =
  (typeof LOADING_PAGES)[keyof typeof LOADING_PAGES];
