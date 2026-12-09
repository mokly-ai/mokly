import type {
  BuildState,
  OperatorPublication,
  Subscription,
} from "../api/types";

/**
 * How the operator section writes the numbers and the days the API answers
 * with. Written out rather than taken from a locale formatter, so a count and
 * a day read the same wherever the product is built and whatever ICU data it
 * finds, as the billing facts do.
 */

const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/** What a last-active date reads for an account with none. */
export const notRecorded = "Not recorded";

/** A count with a comma between each group of three digits: 18,204. */
export function count(value: number): string {
  const digits = String(Math.trunc(Math.abs(value)));
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (value < 0 ? "-" : "") + grouped;
}

/** A count and its noun, singular for one: 1 workspace, 2 workspaces. */
export function counted(value: number, noun: string): string {
  return count(value) + " " + noun + (value === 1 ? "" : "s");
}

const byteUnits = ["KB", "MB", "GB", "TB", "PB"];

/**
 * Stored bytes in decimal units with one decimal place: 0 B, 950 B, 412.6 GB.
 * A value that rounds up to the next unit takes that unit.
 */
export function bytes(value: number): string {
  if (value < 1000) return count(value) + " B";
  let scaled = value / 1000;
  let unit = 0;
  while (Number(scaled.toFixed(1)) >= 1000 && unit < byteUnits.length - 1) {
    scaled /= 1000;
    unit += 1;
  }
  return scaled.toFixed(1) + " " + byteUnits[unit];
}

/** The parts of a calendar date the API answers as `YYYY-MM-DD`. */
function calendarParts(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return undefined;
  const month = months[Number(match[2]) - 1];
  if (month === undefined) return undefined;
  return { year: match[1], month, day: String(Number(match[3])) };
}

/**
 * A UTC calendar day, such as a daily-history row or a last-active date: 15
 * Sep, or 15 Sep 2026 with its year. A date the API cannot have sent reads as
 * it arrived, so nothing is invented.
 */
export function calendarDay(date: string, withYear = false): string {
  const parts = calendarParts(date);
  if (!parts) return date;
  return parts.day + " " + parts.month + (withYear ? " " + parts.year : "");
}

/** The day of an instant in the reader's own time zone: 2 Sep 2026. */
export function instantDay(instant: string): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return instant;
  return (
    date.getDate() + " " + months[date.getMonth()] + " " + date.getFullYear()
  );
}

/** The minute of an instant in the reader's own time zone: 15 Sep, 16:30. */
export function instantMoment(instant: string): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return instant;
  const pad = (value: number) => String(value).padStart(2, "0");
  return (
    date.getDate() +
    " " +
    months[date.getMonth()] +
    ", " +
    pad(date.getHours()) +
    ":" +
    pad(date.getMinutes())
  );
}

/** The day an instant fell on, without its year: 15 Sep. */
export function instantShortDay(instant: string): string {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return instant;
  return date.getDate() + " " + months[date.getMonth()];
}

/** How a build ended, or the state it is in, as a table cell names it. */
export const buildResults = {
  queued: "Queued",
  running: "Running",
  published: "Published",
  failed: "Failed",
  "timed-out": "Timed out",
  superseded: "Superseded",
  cancelled: "Cancelled",
} as const satisfies Record<BuildState, string>;

/** The state of a publication or an upload attempt, as a table cell names it. */
export const publicationStates = {
  uploading: "Uploading",
  validating: "Validating",
  ready: "Ready",
  failed: "Failed",
  expired: "Expired",
} as const satisfies Record<OperatorPublication["state"], string>;

/** What Stripe reports about a subscription, in the product's own words. */
const subscriptionStates = {
  trialing: "Trial",
  active: "Active",
  past_due: "Past due",
  canceled: "Cancelled",
  unpaid: "Unpaid",
  incomplete: "Incomplete",
  incomplete_expired: "Expired",
  paused: "Paused",
} as const satisfies Record<Subscription["status"], string>;

/**
 * A subscription's state, with the day it renews, ends or leaves its trial
 * where Stripe reports one: Active, renews 15 Oct.
 */
export function subscriptionState(subscription: Subscription): string {
  const state = subscriptionStates[subscription.status];
  const end = subscription.currentPeriodEnd;
  if (subscription.status === "trialing" && subscription.trialEnd)
    return state + ", ends " + instantShortDay(subscription.trialEnd);
  if (subscription.cancelAtPeriodEnd && end)
    return state + ", ends " + instantShortDay(end);
  if (subscription.status === "active" && end)
    return state + ", renews " + instantShortDay(end);
  return state;
}

/** The branch or the pull request a build or a publication is for. */
export function referenceName(record: {
  branch: string | null;
  pullRequest: number | null;
}): string {
  if (record.pullRequest !== null) return "#" + record.pullRequest;
  return record.branch ?? "";
}

/** The seven characters of a commit a reader recognizes it by. */
export function shortCommit(sha: string | null): string {
  return sha === null ? "" : sha.slice(0, 7);
}

/** The Stripe Dashboard, where revenue is read. */
export const stripeDashboard = "https://dashboard.stripe.com/";

/** One customer in the Stripe Dashboard. */
export function stripeCustomer(customerId: string): string {
  return stripeDashboard + "customers/" + encodeURIComponent(customerId);
}
