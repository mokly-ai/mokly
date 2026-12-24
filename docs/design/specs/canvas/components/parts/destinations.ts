/**
 * The Component explorer artboards of the Canvas viewer family: a changed
 * component compared on its variant set, its usage, the screens that its
 * change affects, a screen that also changed its own props, screen
 * inspection while it waits or is unavailable, and a removed saved variant
 * with the removed screen that used it, on Browse, on Inspect, and on its
 * Changes tab. `../../parts/destinations.ts` spreads them into
 * `CANVAS_PAGES`, so Canvas links reach them.
 */
export const EXPLORER_PAGES = {
  explorerCompare: "app/viewer/components/compare",
  explorerCompareCurrent: "app/viewer/components/compare/current",
  explorerCompareSide: "app/viewer/components/compare/side-by-side",
  explorerCompareDifference: "app/viewer/components/compare/difference",
  explorerCompareProps: "app/viewer/components/compare/props",
  explorerUsage: "app/viewer/components/usage",
  explorerUsageLoading: "app/viewer/components/usage/loading",
  explorerUsageFailed: "app/viewer/components/usage/failed",
  explorerUsageAll: "app/viewer/components/usage/all",
  explorerUsageInspect: "app/viewer/components/usage/inspect",
  explorerUsageLong: "app/viewer/components/usage/long",
  explorerAffected: "app/viewer/components/affected",
  explorerAffectedDetails: "app/viewer/components/affected/details",
  explorerAffectedDirect: "app/viewer/components/affected/direct",
  explorerInspection: "app/viewer/components/inspection",
  explorerInspectionUnavailable: "app/viewer/components/inspection/unavailable",
  explorerInspectionBrowse: "app/viewer/components/inspection/browse",
  explorerInspectionUnavailableBrowse:
    "app/viewer/components/inspection/unavailable-browse",
  explorerRemoved: "app/viewer/components/removed",
  explorerRemovedChanges: "app/viewer/components/removed/changes",
  explorerRemovedBrowse: "app/viewer/components/removed/browse",
  explorerConsumer: "app/viewer/components/removed/consumer",
  explorerConsumerChanges: "app/viewer/components/removed/consumer-changes",
} as const;

export type ExplorerDestination =
  (typeof EXPLORER_PAGES)[keyof typeof EXPLORER_PAGES];
