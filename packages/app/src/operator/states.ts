import type {
  BuildState,
  OperatorPublication,
  Subscription,
} from "../api/types";
import type { StatusTone } from "../components/controls";

import { instantShortDay } from "./format";

/**
 * The words and the badge tone of each state the operator section names. The
 * word carries the state; the tone only repeats it. Keyed by every state, so
 * a state the API adds fails to compile until it has words.
 */

/** One state as a badge says it. */
export interface StateWords {
  label: string;
  tone: StatusTone;
}

/** How a build ended, or the state it is in. */
export const buildStates = {
  queued: { label: "Queued", tone: "neutral" },
  running: { label: "Running", tone: "neutral" },
  published: { label: "Published", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  "timed-out": { label: "Timed out", tone: "warning" },
  superseded: { label: "Superseded", tone: "neutral" },
  cancelled: { label: "Cancelled", tone: "neutral" },
} as const satisfies Record<BuildState, StateWords>;

/** Where a publication or an upload attempt stands. */
export const publicationStates = {
  uploading: { label: "Uploading", tone: "neutral" },
  validating: { label: "Validating", tone: "neutral" },
  ready: { label: "Ready", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  expired: { label: "Expired", tone: "neutral" },
} as const satisfies Record<OperatorPublication["state"], StateWords>;

/** What Stripe reports about a subscription, in the product's own words. */
const subscriptionStates = {
  trialing: { label: "Trial", tone: "success" },
  active: { label: "Active", tone: "success" },
  past_due: { label: "Past due", tone: "warning" },
  canceled: { label: "Cancelled", tone: "neutral" },
  unpaid: { label: "Unpaid", tone: "warning" },
  incomplete: { label: "Incomplete", tone: "warning" },
  incomplete_expired: { label: "Expired", tone: "neutral" },
  paused: { label: "Paused", tone: "neutral" },
} as const satisfies Record<Subscription["status"], StateWords>;

/**
 * A subscription's state as its badge says it, with the day it renews, ends
 * or leaves its trial where Stripe reports one: Active, renews 15 Oct.
 */
export function subscriptionState(subscription: Subscription): StateWords {
  const { label, tone } = subscriptionStates[subscription.status];
  const end = subscription.currentPeriodEnd;
  if (subscription.status === "trialing" && subscription.trialEnd)
    return {
      label: label + ", ends " + instantShortDay(subscription.trialEnd),
      tone,
    };
  if (subscription.cancelAtPeriodEnd && end)
    return { label: label + ", ends " + instantShortDay(end), tone };
  if (subscription.status === "active" && end)
    return { label: label + ", renews " + instantShortDay(end), tone };
  return { label, tone };
}
