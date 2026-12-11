import { planLabel } from "../api/labels";
import type { OperatorDay, OperatorOverview } from "../api/types";
import {
  formatChange,
  formatCount,
  formatRate,
  formatStorage,
} from "../components/charts/format";
import type { DayValue } from "../components/charts/time-charts";
import type { TileChange } from "../components/dashboard/metric-tile";

import { calendarDay, calendarYear, counted, daysBefore } from "./format";

/**
 * What the overview computes from its read: the four tiles with their
 * changes and trends, the day series of its charts and their summaries, and
 * the builds' success rate. The stored history comes newest first.
 */

/** One tile of the overview: its label, its figure, its change and trend. */
export interface OverviewTile {
  label: string;
  value: string;
  change?: TileChange;
  detail?: string;
  trend?: readonly number[];
}

/** The tiles' labels, which a tile keeps while the read runs. */
export const tileLabels = [
  "Users",
  "30-day active users",
  "Workspaces",
  "Storage",
] as const;

type Series = "users" | "active30Days" | "workspaces" | "storedBytes";

/**
 * The change of one series from the stored day `days` before the newest to
 * the newest. When that day is missing, there is no change, because an
 * estimate from another day could mislead.
 */
function changeOf(
  history: readonly OperatorDay[],
  key: Series,
  days: number,
  format: (value: number) => string = formatCount,
): { change?: TileChange } {
  const newest = history[0];
  if (newest === undefined) return {};
  const earlier = history.find(
    (day) => day.day === daysBefore(newest.day, days),
  );
  if (earlier === undefined) return {};
  const change = newest[key] - earlier[key];
  return {
    change: {
      text: formatChange(change, format) + " in " + days + " days",
      direction: change > 0 ? "up" : change < 0 ? "down" : "flat",
    },
  };
}

/** One series of the stored days, oldest first, for a sparkline. */
function trendOf(
  history: readonly OperatorDay[],
  key: Series,
): { trend?: readonly number[] } {
  return history.length > 1
    ? { trend: [...history].reverse().map((day) => day[key]) }
    : {};
}

/**
 * The four tiles. Each figure is the total when the overview is read, with
 * one related total on its line beneath, and each change and trend come from
 * the stored days.
 */
export function overviewTiles(overview: OperatorOverview): OverviewTile[] {
  const { people, workspaces, billing, history } = overview;
  const plans = workspaces.plans;
  const workspaceTotal = plans.reduce((sum, plan) => sum + plan.workspaces, 0);
  return [
    {
      label: "Users",
      value: formatCount(people.users),
      ...changeOf(history, "users", 7),
      detail: counted(people.signUps30Days, "sign-up") + " in 30 days",
      ...trendOf(history, "users"),
    },
    {
      label: "30-day active users",
      value: formatCount(people.active30Days),
      ...changeOf(history, "active30Days", 30),
      detail: formatCount(people.active90Days) + " active in 90 days",
      ...trendOf(history, "active30Days"),
    },
    {
      label: "Workspaces",
      value: formatCount(workspaceTotal),
      ...changeOf(history, "workspaces", 30),
      detail: plans
        .map(
          (plan) => formatCount(plan.workspaces) + " " + planLabel(plan.plan),
        )
        .join(" · "),
      ...trendOf(history, "workspaces"),
    },
    {
      label: "Storage",
      value: formatStorage(billing.storedBytes),
      ...changeOf(history, "storedBytes", 30, formatStorage),
      detail:
        counted(workspaces.publications, "publication") +
        " · " +
        counted(workspaces.projects, "project"),
      ...trendOf(history, "storedBytes"),
    },
  ];
}

/** One daily series of the stored days, oldest first, for a time chart. */
export function daySeries(
  history: readonly OperatorDay[],
  key: "signUps" | "active30Days",
): DayValue[] {
  return [...history]
    .reverse()
    .map((day) => ({ day: calendarDay(day.day), value: day[key] }));
}

/**
 * The span a chart's summary names: the first and the newest stored day,
 * with the year once where both fall in one year.
 */
export function storedSpan(history: readonly OperatorDay[]): string {
  const newest = history[0];
  const first = history[history.length - 1];
  if (newest === undefined || first === undefined) return "";
  const oneYear = calendarYear(first.day) === calendarYear(newest.day);
  return (
    calendarDay(first.day, !oneYear) + " to " + calendarDay(newest.day, true)
  );
}

/** The text alternative of the sign-ups chart. */
export function signUpsSummary(history: readonly OperatorDay[]): string {
  const newest = history[0];
  if (newest === undefined) return "";
  const most = Math.max(...history.map((day) => day.signUps));
  return (
    "Sign-ups per day, " +
    storedSpan(history) +
    ": up to " +
    formatCount(most) +
    " a day, " +
    formatCount(newest.signUps) +
    " on " +
    calendarDay(newest.day) +
    "."
  );
}

/** The text alternative of the active users chart. */
export function activeSummary(history: readonly OperatorDay[]): string {
  const newest = history[0];
  const first = history[history.length - 1];
  if (newest === undefined || first === undefined) return "";
  const way =
    newest.active30Days > first.active30Days
      ? ", rising to "
      : newest.active30Days < first.active30Days
        ? ", falling to "
        : ", holding at ";
  return (
    "30-day active users, " +
    storedSpan(history) +
    ": " +
    formatCount(first.active30Days) +
    " on " +
    calendarDay(first.day) +
    way +
    formatCount(newest.active30Days) +
    " on " +
    calendarDay(newest.day) +
    "."
  );
}

/** The builds' results, in the order of the card's legend. */
export const buildResults = [
  { key: "published", label: "Published" },
  { key: "superseded", label: "Superseded" },
  { key: "timedOut", label: "Timed out" },
  { key: "failed", label: "Failed" },
  { key: "cancelled", label: "Cancelled" },
] as const;

/**
 * Builds that published, of the builds that ran to a result: published,
 * failed and timed out. Cancelled and superseded builds stopped before one.
 * With no such build, there is no rate.
 */
export function successRate(
  builds: OperatorOverview["builds"],
): string | undefined {
  const finished = builds.published + builds.failed + builds.timedOut;
  return finished === 0 ? undefined : formatRate(builds.published, finished);
}
