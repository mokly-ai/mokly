import type { ReactNode } from "react";

import type { Billing, Session } from "../../api/types";
import type { SessionState } from "../../session/context";
import { emptyAgentPool } from "../agent-pool-fixture";

/**
 * The stand-in of `checkout-upgrade.test.ts`, which resolves each import of
 * `data/billing.ts` and `session/context.tsx` to this module. Starting
 * Checkout answers `boundary.checkoutUrl`, and each billing read answers the
 * next plan of `boundary.plans`. Both count what was asked of them. Every
 * other export of `data/billing.ts` is the real one. The reader is signed in
 * as `owner` from the first render.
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

/** The session every render reads: the workspace's owner. */
export const owner: Session = {
  user: {
    id: "01994f10-0000-7000-8000-000000000011",
    name: "Owner",
    email: "owner@example.com",
    githubConnected: true,
    githubTokenUsable: true,
  },
  csrfToken: "csrf",
  workspaceIds: ["01994f10-0000-7000-8000-000000000044"],
};

/** The session provider, which holds nothing here. */
export function SessionProvider({ children }: { children: ReactNode }) {
  return children;
}

/** The session state, signed in as the owner from the first render. */
export function useSession() {
  const state: SessionState = { status: "signed-in", session: owner };
  const settled = async () => undefined;
  return { state, reload: settled, adopt: () => undefined, signOut: settled };
}
