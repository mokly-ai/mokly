/**
 * The Loading and recovery artboards of the Canvas viewer family. `../../parts/destinations.ts`
 * spreads them into `CANVAS_PAGES`, so Canvas links reach them. Each key
 * starts with `loading`, so no key of another state kind replaces one.
 */
export const LOADING_PAGES = {
  loadingCatalogue: "app/viewer/loading/catalogue",
  loadingCatalogueFailed: "app/viewer/loading/catalogue/failed",
  loadingCatalogueVersion: "app/viewer/loading/catalogue/version",
  loadingEntry: "app/viewer/loading/entry",
  loadingEntrySwitch: "app/viewer/loading/entry/switch",
  loadingEntryFailed: "app/viewer/loading/entry/failed",
  loadingEntryComponent: "app/viewer/loading/entry/component",
  loadingEntryComponentFailed: "app/viewer/loading/entry/component-failed",
  loadingEntryLiveFailed: "app/viewer/loading/entry/live-failed",
  loadingChanges: "app/viewer/loading/changes",
  loadingChangesPreparing: "app/viewer/loading/changes/preparing",
  loadingChangesUnavailable: "app/viewer/loading/changes/unavailable",
  loadingChangesEmpty: "app/viewer/loading/changes/empty",
  loadingChangesWithout: "app/viewer/loading/changes/without-changes",
  loadingMissing: "app/viewer/loading/missing",
} as const;

export type LoadingDestination =
  (typeof LOADING_PAGES)[keyof typeof LOADING_PAGES];
