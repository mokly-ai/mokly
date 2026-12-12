import type { Billing } from "../../api/types";
import { emptyAgentPool } from "../agent-pool-fixture";

/**
 * The stand-in of `checkout-upgrade.test.ts`, which resolves each import of
 * `data/billing.ts` to this module. Starting Checkout answers
 * `boundary.checkoutUrl`, and each billing read answers the next plan of
 * `boundary.plans`. Both count what was asked of them. Every other export of
 * `data/billing.ts` is the real one.
 */
export * from "../../data/billing";

/** What the two requests answer and how often each was sent. */
export const boundary = {
  checkoutUrl: "https://checkout.stripe.test/c/pay/cs_test_window",
  plans: [] as Billing["plan"][],
  starts: 0,
  reads: 0,
};

/** Put both requests back at rest before the next test. */
export function settle(): void {
  boundary.plans = [];
  boundary.starts = 0;
  boundary.reads = 0;
}

/** Start Checkout, and answer the address of its hosted page. */
export function startCheckout(): Promise<string> {
  boundary.starts += 1;
  return Promise.resolve(boundary.checkoutUrl);
}

/** Read billing, answering the next plan the test queued. */
export function readBilling(): Promise<Billing> {
  const plan =
    boundary.plans[Math.min(boundary.reads, boundary.plans.length - 1)];
  boundary.reads += 1;
  if (plan === undefined) return Promise.reject(new Error("no plan queued"));
  return Promise.resolve({
    plan,
    seats: [],
    subscription: null,
    agentPool: emptyAgentPool(plan, 0),
    manageable: true,
    checkoutAvailable: plan === "free",
  });
}
