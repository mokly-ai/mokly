import { formatCount } from "../components/charts/format";

/**
 * How the operator section writes the days and the times the API answers
 * with. Written out rather than taken from a locale formatter, so a day reads
 * the same wherever the product is built and whatever ICU data it finds, as
 * the billing facts do. The words and tones of each state are in
 * `states.ts`.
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

/** A count and its noun, singular for one: 1 sign-up, 2 sign-ups. */
export function counted(value: number, noun: string): string {
  return formatCount(value) + " " + noun + (value === 1 ? "" : "s");
}

/** The year, month and day of a calendar date the API answers as `YYYY-MM-DD`. */
function calendarParts(date: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return undefined;
  const month = months[Number(match[2]) - 1];
  if (month === undefined) return undefined;
  return { year: match[1], month, day: String(Number(match[3])) };
}

/**
 * A UTC calendar day, such as a stored day or a last-active date: 15 Sep, or
 * 15 Sep 2026 with its year. A date the API cannot have sent reads as it
 * arrived, so nothing is invented.
 */
export function calendarDay(date: string, withYear = false): string {
  const parts = calendarParts(date);
  if (!parts) return date;
  return parts.day + " " + parts.month + (withYear ? " " + parts.year : "");
}

/** The year of a calendar date, or nothing for one the API cannot have sent. */
export function calendarYear(date: string): string | undefined {
  return calendarParts(date)?.year;
}

/** The calendar date `days` days before a `YYYY-MM-DD` date, in UTC. */
export function daysBefore(date: string, days: number): string {
  const time = Date.parse(date + "T00:00:00Z");
  if (Number.isNaN(time)) return date;
  return new Date(time - days * 86_400_000).toISOString().slice(0, 10);
}

/** Today's UTC calendar date, as the API writes a stored day. */
export function utcToday(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * A last-active date as the lists say it, from the stored UTC day: "Today",
 * "Yesterday" or "N days ago" up to 30 days, then the date, such as "14 Aug".
 * A day after `today`, which only a clock behind the API's gives, reads as
 * today.
 */
export function relativeDay(date: string, today: string): string {
  const then = Date.parse(date + "T00:00:00Z");
  const now = Date.parse(today + "T00:00:00Z");
  if (Number.isNaN(then) || Number.isNaN(now)) return date;
  const days = Math.round((now - then) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days <= 30) return days + " days ago";
  return calendarDay(date);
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
