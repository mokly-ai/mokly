import type { OverviewTotals } from "../../../fixtures/operator";
import {
  history,
  monthBefore,
  newestDay,
  weekBefore,
} from "../../../fixtures/operator-history";
import type { HistoryDay } from "../../../fixtures/operator-history";
import { formatChange, formatCount, formatStorage } from "../charts/format";
import type { TileChange } from "../dashboard/metric-tile";

/** One tile of the overview: its label, its figure, its change and trend. */
export interface OverviewTile {
  label: string;
  value: string;
  change?: TileChange;
  detail?: string;
  trend?: readonly number[];
}

type Series = "users" | "active" | "workspaces" | "storage";

/** A count and its noun, singular for one. */
function counted(count: number, noun: string): string {
  return formatCount(count) + " " + noun + (count === 1 ? "" : "s");
}

/** The change of one series over the stored days before its newest. */
function changeOf(
  key: Series,
  from: HistoryDay,
  span: string,
  format: (value: number) => string = formatCount,
): TileChange {
  const change = newestDay[key] - from[key];
  return {
    text: formatChange(change, format) + " in " + span,
    direction: change > 0 ? "up" : change < 0 ? "down" : "flat",
  };
}

/**
 * The four tiles. Each figure is the total when the overview is read, with
 * one related total on its line beneath, and each change and trend come from
 * the stored days. A fresh environment has
 * no stored day, so its tiles draw their figures alone.
 */
export function overviewTiles(
  totals: OverviewTotals,
  stored: boolean,
): OverviewTile[] {
  const trend = (key: Series) =>
    stored ? { trend: history.map((day) => day[key]) } : {};
  const change = (...args: Parameters<typeof changeOf>) =>
    stored ? { change: changeOf(...args) } : {};
  return [
    {
      label: "Users",
      value: formatCount(totals.users),
      ...change("users", weekBefore, "7 days"),
      detail: counted(totals.signUpsThirty, "sign-up") + " in 30 days",
      ...trend("users"),
    },
    {
      label: "30-day active users",
      value: formatCount(totals.activeThirty),
      ...change("active", monthBefore, "30 days"),
      detail: formatCount(totals.activeNinety) + " active in 90 days",
      ...trend("active"),
    },
    {
      label: "Workspaces",
      value: formatCount(totals.free + totals.team),
      ...change("workspaces", monthBefore, "30 days"),
      detail:
        formatCount(totals.free) +
        " Free · " +
        formatCount(totals.team) +
        " Team",
      ...trend("workspaces"),
    },
    {
      label: "Storage",
      value: formatStorage(totals.storage),
      ...change("storage", monthBefore, "30 days", formatStorage),
      detail:
        counted(totals.publications, "publication") +
        " · " +
        counted(totals.projects, "project"),
      ...trend("storage"),
    },
  ];
}

/** Builds that published, of the builds that ran to a result. */
export function successRate(builds: OverviewTotals["builds"]): string {
  const finished = builds.published + builds.failed + builds.timedOut;
  if (finished === 0) return "";
  const tenths = Math.round((builds.published * 1000) / finished);
  return Math.floor(tenths / 10) + "." + (tenths % 10) + "%";
}
