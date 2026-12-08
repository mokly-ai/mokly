/**
 * Where a viewer card's Open billing leads, and where that Billing pane
 * returns to. Billing opens over the page that the card is on, so each page
 * that offers an owner Open billing has a Billing drawing of its own, whose
 * Close and compact way back return to that page. Each destination takes the
 * page as a required argument, so no card can open Billing over a page the
 * reader did not leave, and no Billing drawing can return to another page.
 */

import { sample } from "../../../fixtures/product";

/**
 * The viewer pages whose card offers an owner Open billing, each in a private
 * project on the free plan: a branch and a pull request, whose stage holds
 * the Team card, and a build that the plan refused, on the build's own page.
 */
export type BillingOpener = "branch" | "pull-request" | "build";

/** Each page's drawing, and the drawing of Billing opened over that page. */
const openers = {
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
} as const satisfies Record<BillingOpener, { page: string; billing: string }>;

/** The Billing drawing that a viewer page's Open billing opens over it. */
export function viewerBilling(opener: BillingOpener): string {
  return openers[opener].billing;
}

/** Where that Billing pane's Close returns: the page that the card is on. */
export function viewerBillingClose(opener: BillingOpener): string {
  return openers[opener].page;
}

/**
 * The compact bar's way back from that Billing pane's full-screen route: the
 * same page that Close returns to on a wide surface, named by the project's
 * name, with which the heading of each of these pages starts.
 */
export function viewerBillingBack(opener: BillingOpener): {
  label: string;
  to: string;
} {
  return { label: sample.project, to: openers[opener].page };
}
