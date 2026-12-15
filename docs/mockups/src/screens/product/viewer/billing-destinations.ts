/**
 * Where a viewer page's Upgrade leads, and where that Checkout landing
 * returns to. Upgrade leaves for Stripe's Checkout from the page that its
 * plan line is on, and the landing confirms the plan over that page, so each
 * page that offers an owner Upgrade has a landing of its own, whose Close and
 * compact way back return to that page. Each destination takes the page as a
 * required argument, so no plan line can lead to the landing over a page the
 * reader did not leave, and no landing can return to another page.
 */

import { sample } from "../../../fixtures/product";

/**
 * The viewer pages whose plan line offers an owner Upgrade, each in a private
 * project on the free plan: a branch and a pull request, whose stage holds
 * the Team card, a build that the plan refused, on the build's own page, and
 * a branch whose Agent tab holds the Team card of agent sessions.
 */
export type UpgradePage = "branch" | "pull-request" | "build" | "agent";

/** Each page's drawing, and the drawing of the landing over that page. */
const pages = {
  branch: {
    page: "product/viewer/standalone/plan",
    billing: "product/settings/billing/viewer",
  },
  "pull-request": {
    page: "product/viewer/pull-request/plan",
    billing: "product/settings/billing/viewer/pull-request",
  },
  build: {
    page: "product/viewer/standalone/build/failed/plan",
    billing: "product/settings/billing/viewer/build",
  },
  agent: {
    page: "product/viewer/standalone/agent/plan",
    billing: "product/settings/billing/viewer/agent",
  },
} as const satisfies Record<UpgradePage, { page: string; billing: string }>;

/** The Checkout landing that a viewer page's Upgrade leads to. */
export function viewerBilling(page: UpgradePage): string {
  return pages[page].billing;
}

/** Where that landing's Close returns: the page that the plan line is on. */
export function viewerBillingClose(page: UpgradePage): string {
  return pages[page].page;
}

/**
 * The compact bar's way back from that landing's full-screen Billing route:
 * the same page that Close returns to on a wide surface, named by the
 * project's name, with which the heading of each of these pages starts.
 */
export function viewerBillingBack(page: UpgradePage): {
  label: string;
  to: string;
} {
  return { label: sample.project, to: pages[page].page };
}
