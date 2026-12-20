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
  explorerCompare: "viewer-design/canvas/components/compare",
  explorerCompareCurrent: "viewer-design/canvas/components/compare/current",
  explorerCompareSide: "viewer-design/canvas/components/compare/side-by-side",
  explorerCompareDifference:
    "viewer-design/canvas/components/compare/difference",
  explorerCompareProps: "viewer-design/canvas/components/compare/props",
  explorerUsage: "viewer-design/canvas/components/usage",
  explorerUsageLoading: "viewer-design/canvas/components/usage/loading",
  explorerUsageFailed: "viewer-design/canvas/components/usage/failed",
  explorerUsageBrowse: "viewer-design/canvas/components/usage/browse",
  explorerAffected: "viewer-design/canvas/components/affected",
  explorerAffectedDetails: "viewer-design/canvas/components/affected/details",
  explorerAffectedDirect: "viewer-design/canvas/components/affected/direct",
  explorerInspection: "viewer-design/canvas/components/inspection",
  explorerInspectionUnavailable:
    "viewer-design/canvas/components/inspection/unavailable",
  explorerInspectionBrowse: "viewer-design/canvas/components/inspection/browse",
  explorerInspectionUnavailableBrowse:
    "viewer-design/canvas/components/inspection/unavailable-browse",
  explorerRemoved: "viewer-design/canvas/components/removed",
  explorerRemovedChanges: "viewer-design/canvas/components/removed/changes",
  explorerRemovedBrowse: "viewer-design/canvas/components/removed/browse",
  explorerConsumer: "viewer-design/canvas/components/removed/consumer",
  explorerConsumerChanges:
    "viewer-design/canvas/components/removed/consumer-changes",
} as const;

export type ExplorerDestination =
  (typeof EXPLORER_PAGES)[keyof typeof EXPLORER_PAGES];
