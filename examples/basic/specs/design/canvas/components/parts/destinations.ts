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
  explorerCompare: "design/canvas/components/compare",
  explorerCompareCurrent: "design/canvas/components/compare/current",
  explorerCompareSide: "design/canvas/components/compare/side-by-side",
  explorerCompareDifference: "design/canvas/components/compare/difference",
  explorerCompareProps: "design/canvas/components/compare/props",
  explorerUsage: "design/canvas/components/usage",
  explorerUsageLoading: "design/canvas/components/usage/loading",
  explorerUsageFailed: "design/canvas/components/usage/failed",
  explorerUsageBrowse: "design/canvas/components/usage/browse",
  explorerAffected: "design/canvas/components/affected",
  explorerAffectedDetails: "design/canvas/components/affected/details",
  explorerAffectedDirect: "design/canvas/components/affected/direct",
  explorerInspection: "design/canvas/components/inspection",
  explorerInspectionUnavailable:
    "design/canvas/components/inspection/unavailable",
  explorerInspectionBrowse: "design/canvas/components/inspection/browse",
  explorerInspectionUnavailableBrowse:
    "design/canvas/components/inspection/unavailable-browse",
  explorerRemoved: "design/canvas/components/removed",
  explorerRemovedChanges: "design/canvas/components/removed/changes",
  explorerRemovedBrowse: "design/canvas/components/removed/browse",
  explorerConsumer: "design/canvas/components/removed/consumer",
  explorerConsumerChanges: "design/canvas/components/removed/consumer-changes",
} as const;

export type ExplorerDestination =
  (typeof EXPLORER_PAGES)[keyof typeof EXPLORER_PAGES];
