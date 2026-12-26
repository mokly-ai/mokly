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
} as const satisfies NavigationState["canvas"];

/**
 * The authored transitions of the Component explorer artboards.
 * `../../parts/navigation_states.ts` spreads them into the family's states.
 * The changed Default variant moves between Browse and Inspect, and the
 * Inspect tab of its Overlay keeps Overlay chosen for a return to Browse
 * while Inspect shows the current frames. No artboard shows Inspect with
 * Side by side or Difference chosen, or a sheet of these states closed
 * again, so those controls are pictures. The affected screens and Welcome
 * on the direct-change branch have no Inspect artboard on their branch, so
 * that tab is a picture. On that branch, Welcome's phone shows the panel
 * sheet open, so the dock's Browse opens the same artboard. While Details
 * waits for its preview, the state is runtime-only, so no link opens it: the
 * Browse tab of its Inspect opens Details' Browse of the canonical branch,
 * and the Inspect tab of its Browse is a picture. Without inspection
 * metadata, the two tabs open each other. The removed Compact's tabs move
 * between Browse and Inspect, which its comparison shares.
 */
export const EXPLORER_NAVIGATION_STATES = {
  [E.explorerCompare]: fitted(E.explorerCompare, {
    inspectTab: E.explorerCompareProps,
  }),
  [E.explorerCompareCurrent]: fitted(E.explorerCompareCurrent, {
    inspectTab: E.explorerUsageInspect,
  }),
  [E.explorerCompareSide]: fitted(E.explorerCompareSide),
  [E.explorerCompareDifference]: fitted(E.explorerCompareDifference),
  [E.explorerCompareProps]: fitted(E.explorerCompareProps, {
    browseTab: E.explorerCompare,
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
  }),
  [E.explorerAffected]: fitted(E.explorerAffected),
  [E.explorerAffectedDetails]: fitted(E.explorerAffectedDetails),
  [E.explorerAffectedDirect]: fitted(E.explorerAffectedDirect, {
    panelSheet: E.explorerAffectedDirect,
  }),
  [E.explorerInspection]: fitted(E.explorerInspection, {
    browseTab: CANVAS_PAGES.added,
  }),
  [E.explorerInspectionUnavailable]: fitted(E.explorerInspectionUnavailable, {
    browseTab: E.explorerInspectionUnavailableBrowse,
  }),
  [E.explorerInspectionBrowse]: fitted(E.explorerInspectionBrowse),
  [E.explorerInspectionUnavailableBrowse]: fitted(
    E.explorerInspectionUnavailableBrowse,
    {
      inspectTab: E.explorerInspectionUnavailable,
    },
  ),
  [E.explorerRemoved]: fitted(E.explorerRemoved, {
    browseTab: E.explorerRemovedBrowse,
  }),
  [E.explorerRemovedBrowse]: fitted(E.explorerRemovedBrowse, {
    inspectTab: E.explorerRemoved,
  }),
  [E.explorerRemovedSide]: fitted(E.explorerRemovedSide, {
    inspectTab: E.explorerRemoved,
  }),
  [E.explorerConsumer]: fitted(E.explorerConsumer),
} satisfies Record<ExplorerDestination, NavigationState>;
