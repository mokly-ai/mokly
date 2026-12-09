/**
 * The operator section's overview: the totals Mokly Cloud counts now and the
 * daily counts its maintenance job stores. Mockup data only. Every count is
 * written here, already formatted, because the running screen reads each one
 * from the overview operation and formats it once.
 */

/** One labelled count, as a fact row shows it. */
export type OperatorCount = readonly [label: string, value: string];

/** The overview's four groups of totals. */
export type OperatorTotals = Record<
  "people" | "workspaces" | "builds" | "billing",
  readonly OperatorCount[]
>;

/** The totals of each overview section, in the order the section lists them. */
export const operatorTotals: OperatorTotals = {
  people: [
    ["Users", "1,284"],
    ["Sign-ups, 7 days", "37"],
    ["Sign-ups, 30 days", "142"],
    ["Active, 30 days", "611"],
    ["Active, 90 days", "903"],
  ],
  workspaces: [
    ["Free", "402"],
    ["Team", "58"],
    ["Projects", "731"],
    ["Publications", "18,204"],
  ],
  /** Builds that ended in the last 30 days, by how each ended. */
  builds: [
    ["Published", "3,912"],
    ["Failed", "287"],
    ["Timed out", "14"],
    ["Cancelled", "96"],
    ["Superseded", "641"],
  ],
  billing: [
    ["Subscriptions", "58"],
    ["Editor seats", "214"],
    ["Collaborator seats", "97"],
    ["Storage", "412.6 GB"],
  ],
};

/**
 * A fresh environment on the day it opens: the operator's own account and
 * nothing else, before the daily job has counted once.
 */
export const operatorFreshTotals: OperatorTotals = {
  people: [
    ["Users", "1"],
    ["Sign-ups, 7 days", "1"],
    ["Sign-ups, 30 days", "1"],
    ["Active, 30 days", "1"],
    ["Active, 90 days", "1"],
  ],
  workspaces: [
    ["Free", "0"],
    ["Team", "0"],
    ["Projects", "0"],
    ["Publications", "0"],
  ],
  builds: [
    ["Published", "0"],
    ["Failed", "0"],
    ["Timed out", "0"],
    ["Cancelled", "0"],
    ["Superseded", "0"],
  ],
  billing: [
    ["Subscriptions", "0"],
    ["Editor seats", "0"],
    ["Collaborator seats", "0"],
    ["Storage", "0 B"],
  ],
};

/** The Stripe Dashboard, where revenue is read. */
export const stripeDashboard = "https://dashboard.stripe.com/";

/**
 * The daily-history columns, with the share of the width each takes. Sign-ups
 * and builds count that day; every other column is the total at the end of
 * the day. A phone keeps the first four.
 */
export const historyColumns = [
  { key: "day", label: "Day", flex: 1 },
  { key: "users", label: "Users", flex: 1 },
  { key: "signUps", label: "Sign-ups", flex: 1 },
  { key: "builds", label: "Builds", flex: 1 },
  { key: "active", label: "30-day active", flex: 1.4 },
  { key: "workspaces", label: "Workspaces", flex: 1.3 },
  { key: "projects", label: "Projects", flex: 1.1 },
  { key: "publications", label: "Publications", flex: 1.4 },
] as const;

export type HistoryKey = (typeof historyColumns)[number]["key"];

/** The newest seven days the job counted, newest first. */
export const operatorHistory: readonly Record<HistoryKey, string>[] = [
  {
    day: "15 Sep",
    users: "1,284",
    signUps: "6",
    builds: "151",
    active: "611",
    workspaces: "460",
    projects: "731",
    publications: "18,204",
  },
  {
    day: "14 Sep",
    users: "1,278",
    signUps: "9",
    builds: "174",
    active: "607",
    workspaces: "459",
    projects: "729",
    publications: "18,071",
  },
  {
    day: "13 Sep",
    users: "1,269",
    signUps: "3",
    builds: "42",
    active: "598",
    workspaces: "457",
    projects: "726",
    publications: "17,925",
  },
  {
    day: "12 Sep",
    users: "1,266",
    signUps: "2",
    builds: "38",
    active: "596",
    workspaces: "457",
    projects: "725",
    publications: "17,889",
  },
  {
    day: "11 Sep",
    users: "1,264",
    signUps: "7",
    builds: "163",
    active: "595",
    workspaces: "456",
    projects: "724",
    publications: "17,853",
  },
  {
    day: "10 Sep",
    users: "1,257",
    signUps: "5",
    builds: "158",
    active: "590",
    workspaces: "454",
    projects: "721",
    publications: "17,712",
  },
  {
    day: "9 Sep",
    users: "1,252",
    signUps: "5",
    builds: "149",
    active: "588",
    workspaces: "453",
    projects: "719",
    publications: "17,580",
  },
];
