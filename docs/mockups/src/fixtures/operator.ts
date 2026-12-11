import { lastDays, newestDay } from "./operator-history";

/**
 * The operator section's overview: the totals Mokly Cloud counts when the
 * overview is read, on 15 Sep 2026, beside the stored daily history of
 * `operator-history.ts`. Mockup data only. The totals of the day continue the
 * newest stored day, so the tiles, the charts and the history table agree.
 */

/** How a build ended, in the order the builds bar draws its parts. */
export const buildResults = [
  { key: "published", label: "Published" },
  { key: "superseded", label: "Superseded" },
  { key: "timedOut", label: "Timed out" },
  { key: "failed", label: "Failed" },
  { key: "cancelled", label: "Cancelled" },
] as const;

export type BuildResult = (typeof buildResults)[number]["key"];

/** Every count the overview shows besides the history. */
export interface OverviewTotals {
  users: number;
  activeThirty: number;
  activeNinety: number;
  signUpsThirty: number;
  free: number;
  team: number;
  projects: number;
  publications: number;
  /** The stored blob bytes, in tenths of a gigabyte. */
  storage: number;
  subscriptions: number;
  editorSeats: number;
  collaboratorSeats: number;
  /** Builds that ended in the last 30 days, by how each ended. */
  builds: Record<BuildResult, number>;
}

/**
 * The 30 days' builds split by result. The shares are fixed per thousand, and
 * Published takes what rounding leaves, so the parts sum to the whole.
 */
function splitBuilds(total: number): Record<BuildResult, number> {
  const part = (perMille: number) => Math.round((total * perMille) / 1000);
  const rest = {
    superseded: part(129),
    timedOut: part(3),
    failed: part(58),
    cancelled: part(20),
  };
  const taken = Object.values(rest).reduce((sum, count) => sum + count, 0);
  return { published: total - taken, ...rest };
}

/** What 15 Sep has added so far, which no stored day holds yet. */
const today = { signUps: 6, publications: 133, storage: 16 };

/** The overview read on 15 Sep, a day after its newest stored day. */
export const operatorTotals: OverviewTotals = {
  users: newestDay.users + today.signUps,
  activeThirty: newestDay.active + 3,
  activeNinety: Math.round(((newestDay.users + today.signUps) * 703) / 1000),
  signUpsThirty: lastDays("signUps", 29) + today.signUps,
  free: 402,
  team: 58,
  projects: newestDay.projects + 2,
  publications: newestDay.publications + today.publications,
  storage: newestDay.storage + today.storage,
  subscriptions: 58,
  editorSeats: 214,
  collaboratorSeats: 97,
  builds: splitBuilds(lastDays("builds", 30)),
};

/**
 * A fresh environment on the day it opens: the operator's own account and
 * nothing else, before the daily job has counted once.
 */
export const operatorFreshTotals: OverviewTotals = {
  users: 1,
  activeThirty: 1,
  activeNinety: 1,
  signUpsThirty: 1,
  free: 0,
  team: 0,
  projects: 0,
  publications: 0,
  storage: 0,
  subscriptions: 0,
  editorSeats: 0,
  collaboratorSeats: 0,
  builds: {
    published: 0,
    superseded: 0,
    timedOut: 0,
    failed: 0,
    cancelled: 0,
  },
};

/** The Stripe Dashboard, where revenue is read. */
export const stripeDashboard = "https://dashboard.stripe.com/";

/** The newest stored day, with its year, as the overview's header says it. */
export const newestCount = newestDay.day + " 2026";

/**
 * The daily-history columns. Sign-ups and builds count that day; every other
 * column is the total at the end of the day. A phone keeps the first four.
 */
export const historyColumns = [
  { key: "day", label: "Day" },
  { key: "users", label: "Users" },
  { key: "signUps", label: "Sign-ups" },
  { key: "builds", label: "Builds" },
  { key: "active", label: "30-day active" },
  { key: "workspaces", label: "Workspaces" },
  { key: "projects", label: "Projects" },
  { key: "publications", label: "Publications" },
] as const;

/** How many of the newest stored days the history table lists. */
export const historyRows = 14;
