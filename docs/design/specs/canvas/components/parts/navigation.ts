import type { NavigationState } from "../../../parts/navigation_states.js";
import { CANVAS_PAGES } from "../../parts/destinations.js";

import {
  EXPLORER_PAGES as E,
  type ExplorerDestination,
} from "./destinations.js";

/** An artboard whose Fit refits its own frames, with its other transitions. */
const fitted = (
  fit: ExplorerDestination,
  canvas: NonNullable<NavigationState["canvas"]> = {},
): NavigationState => ({ canvas: { ...canvas, fit } });

/** The tabs of the Browse artboards that show the Action's consumers. */
const usageTabs = {
  inspectTab: E.explorerUsageInspect,
  changesTab: E.explorerCompareCurrent,
} as const satisfies NavigationState["canvas"];

/**
 * The authored transitions of the Component explorer artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * The changed Default variant moves between Browse and Inspect in Current
 * and its Changes tab, and its Overlay's Inspect tab keeps Overlay chosen in
 * Changes while Inspect shows the current frames. No artboard shows Inspect
 * with Side by side or Difference on, or a sheet of these states closed
 * again, so those controls are pictures. The affected screens and Welcome
 * on the direct-change branch have no Browse or Inspect artboard on their
 * branch, so those tabs are pictures. On that branch, Welcome's phone shows
 * the Changes sheet open, so the dock's Changes opens the same artboard.
 * Details' inspection states open Details' Changes tab of the canonical
 * branch. While Details waits for its preview, the state is runtime-only, so
 * no link opens it: the Browse tab of its Inspect opens Details' Browse of
 * the canonical branch, and the Inspect tab of its Browse is a picture.
 * Without inspection metadata, the two tabs open each other. The removed Compact's tabs
 * move between Browse, Inspect, and its comparison, and the removed
 * Farewell's between Browse and its Changes tab, which a phone shows in the
 * open panel sheet; no artboard shows that sheet closed, so its close is a
 * picture.
 */
export const EXPLORER_NAVIGATION_STATES = {
  [E.explorerCompare]: fitted(E.explorerCompare, {
    browseTab: E.explorerUsage,
    inspectTab: E.explorerCompareProps,
  }),
  [E.explorerCompareCurrent]: fitted(E.explorerCompareCurrent, {
    browseTab: E.explorerUsage,
    inspectTab: E.explorerUsageInspect,
  }),
  [E.explorerCompareSide]: fitted(E.explorerCompareSide, {
    browseTab: E.explorerUsage,
  }),
  [E.explorerCompareDifference]: fitted(E.explorerCompareDifference, {
    browseTab: E.explorerUsage,
  }),
  [E.explorerCompareProps]: fitted(E.explorerCompareProps, {
    browseTab: E.explorerUsage,
    changesTab: E.explorerCompare,
  }),
  [E.explorerUsage]: fitted(E.explorerUsage, usageTabs),
  [E.explorerUsageAll]: fitted(E.explorerUsageAll, usageTabs),
  [E.explorerUsageLong]: fitted(E.explorerUsageLong, usageTabs),
  [E.explorerUsageLoading]: fitted(E.explorerUsageLoading, usageTabs),
  // After the usage failed to load, the canvas holds no section, so it has
  // no Fit.
  [E.explorerUsageFailed]: {
    canvas: usageTabs,
  },
  [E.explorerUsageInspect]: fitted(E.explorerUsageInspect, {
    browseTab: E.explorerUsage,
    changesTab: E.explorerCompareCurrent,
  }),
  [E.explorerAffected]: fitted(E.explorerAffected),
  [E.explorerAffectedDetails]: fitted(E.explorerAffectedDetails),
  [E.explorerAffectedDirect]: fitted(E.explorerAffectedDirect, {
    panelSheet: E.explorerAffectedDirect,
  }),
  [E.explorerInspection]: fitted(E.explorerInspection, {
    browseTab: CANVAS_PAGES.added,
    changesTab: CANVAS_PAGES.addedChanges,
  }),
  [E.explorerInspectionUnavailable]: fitted(E.explorerInspectionUnavailable, {
    browseTab: E.explorerInspectionUnavailableBrowse,
    changesTab: CANVAS_PAGES.addedChanges,
  }),
  [E.explorerInspectionBrowse]: fitted(E.explorerInspectionBrowse, {
    changesTab: CANVAS_PAGES.addedChanges,
  }),
  [E.explorerInspectionUnavailableBrowse]: fitted(
    E.explorerInspectionUnavailableBrowse,
    {
      inspectTab: E.explorerInspectionUnavailable,
      changesTab: CANVAS_PAGES.addedChanges,
    },
  ),
  [E.explorerRemoved]: fitted(E.explorerRemoved, {
    browseTab: E.explorerRemovedBrowse,
    changesTab: E.explorerRemovedChanges,
  }),
  [E.explorerRemovedBrowse]: fitted(E.explorerRemovedBrowse, {
    inspectTab: E.explorerRemoved,
    changesTab: E.explorerRemovedChanges,
  }),
  [E.explorerRemovedChanges]: fitted(E.explorerRemovedChanges, {
    browseTab: E.explorerRemovedBrowse,
    inspectTab: E.explorerRemoved,
  }),
  [E.explorerConsumer]: fitted(E.explorerConsumer, {
    changesTab: E.explorerConsumerChanges,
  }),
  [E.explorerConsumerChanges]: fitted(E.explorerConsumerChanges, {
    browseTab: E.explorerConsumer,
    panelSheet: E.explorerConsumerChanges,
  }),
} satisfies Record<ExplorerDestination, NavigationState>;
