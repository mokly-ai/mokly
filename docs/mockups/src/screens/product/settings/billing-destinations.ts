/**
 * Where a settings pane's Upgrade leads, and where that Checkout landing
 * returns to. On a wide surface a pane lies in the settings dialog over the
 * page that opened it, which every settings drawing draws as the blank stage
 * of the viewer, so the landing confirms the plan in the dialog over that
 * page, and its Close returns to the page, as the pane's own Close does. On a
 * compact surface the pane is a full-screen route of its own, which Upgrade
 * leaves for Checkout, so the landing's way back returns to the pane, named
 * by the pane's title. Each destination takes the pane as a required
 * argument, so no pane can lead to the landing of another, and no landing
 * can go back to a pane the reader did not leave.
 */

import type { panes, PaneId } from "./panes";

/** The settings panes whose plan line offers an owner Upgrade. */
export type UpgradePane = Extract<PaneId, "project" | "workspace">;

/**
 * Each pane's landing, and the drawing of the pane that the landing's way
 * back returns to, as the owner finds it again, still on the free plan while
 * the landing confirms the plan. The visibility question that offered Upgrade
 * closed when the tab left for Checkout, so the Project pane is at rest, with
 * its project still public. The Workspace pane still draws its plan line.
 */
const landings = {
  project: {
    landing: "product/settings/billing/confirming/project",
    pane: "product/settings/project/public",
    title: "Project",
  },
  workspace: {
    landing: "product/settings/billing/confirming/workspace",
    pane: "product/settings/workspace/plan",
    title: "Workspace",
  },
} as const satisfies Record<
  UpgradePane,
  { landing: string; pane: string; title: (typeof panes)[number]["title"] }
>;

/** The Checkout landing that a settings pane's Upgrade leads to. */
export function paneBilling(pane: UpgradePane): string {
  return landings[pane].landing;
}

/**
 * The compact bar's way back from that landing's full-screen Billing route:
 * the pane, named by the title that its heading shows, in place of the
 * settings index.
 */
export function paneBillingBack(pane: UpgradePane): {
  label: string;
  to: string;
} {
  return { label: landings[pane].title, to: landings[pane].pane };
}
