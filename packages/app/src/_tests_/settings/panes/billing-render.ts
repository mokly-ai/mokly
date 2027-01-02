import { createElement } from "react";

import { ApiError } from "../../../api/errors";
import type { Billing, Subscription, Workspace } from "../../../api/types";
import { emptyAgentPool } from "../../agent-pool-fixture";
import { ConfiguredPage } from "../../data/configured-page";
import { tabAt } from "../../page-window";
import { answers, failures } from "../../resource-doubles";
import { draw, recordingPage } from "../../server-render";

/**
 * The Billing pane drawn in Node over one answer of the billing read, for the
 * logic tests of the pane and of its agent pool. The amounts and dates are the
 * read's own, so the pane writes them back.
 */

/** The signed-in owner who reads the pane, by the user ID. */
const owner = "01994f10-0000-7000-8000-000000000011";

const workspace: Workspace = {
  id: "01994f10-0000-7000-8000-000000000077",
  name: "Acme",
  slug: "acme",
  role: "owner",
  plan: "team",
  githubInstallationState: "absent",
  version: 1,
};

/** A live subscription that renews on 15 Oct, with one field changed. */
export function subscription(over: Partial<Subscription> = {}): Subscription {
  return {
    status: "active",
    trialEnd: null,
    currentPeriodEnd: "2030-10-15T12:00:00Z",
    endsAt: null,
    paymentFailedAt: null,
    ...over,
  };
}

/** A Team workspace with two Editors and one Collaborator, read by its owner. */
export function team(over: Partial<Billing> = {}): Billing {
  return {
    plan: "team",
    seats: [
      { kind: "editor", inUse: 2, unitAmountCents: 2000 },
      { kind: "collaborator", inUse: 1, unitAmountCents: 500 },
    ],
    subscription: subscription(),
    agentPool: emptyAgentPool(over.plan ?? "team", 2),
    manageable: true,
    checkoutAvailable: false,
    ...over,
  };
}

/**
 * The answer of the billing read from an API of the previous release, which
 * carries no agent pool. The app meets it during a rollout and after a
 * rollback.
 */
export type PreviousBilling = Omit<Billing, "agentPool">;

/**
 * Draw the pane over one answer, or one failure, of the billing read, in the
 * settings host's record of drafts, as the dialog draws it.
 */
export async function pane(read: Billing | PreviousBilling | ApiError) {
  const { BillingPane } = await import("../../../settings/panes/billing-pane");
  const { DirtyProvider } = await import("../../../settings/dirty");
  if (read instanceof ApiError) failures.set("billing:", read);
  else answers.set("billing:", read);
  try {
    const { html, buttons } = draw(
      recordingPage(tabAt()).page,
      createElement(
        ConfiguredPage,
        null,
        createElement(
          DirtyProvider,
          null,
          createElement(BillingPane, {
            workspace,
            checkout: {
              visit: () => ({ userId: owner, page: undefined }),
              landingCleared: () => undefined,
            },
          }),
        ),
      ),
    );
    return { html, testIDs: buttons.map((button) => button.testID) };
  } finally {
    answers.delete("billing:");
    failures.delete("billing:");
  }
}

/** One row of the pane's facts, as the reader reads it. */
export function fact(label: string, value: string): string {
  return `<dt>${label}</dt><dd>${value}</dd>`;
}
