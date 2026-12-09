import { planLabel } from "../api/labels";
import type { OperatorOverview } from "../api/types";

import { bytes, count } from "./format";
import type { CountRow } from "./parts";

/** The overview's four groups of totals, each in the order its section lists. */
export interface OverviewTotals {
  people: readonly CountRow[];
  workspaces: readonly CountRow[];
  builds: readonly CountRow[];
  billing: readonly CountRow[];
}

/**
 * The totals as the overview's sections list them. The workspaces on each
 * plan come in the catalogue's order of plans, which the answer gives.
 */
export function overviewTotals(overview: OperatorOverview): OverviewTotals {
  const { people, workspaces, builds, billing } = overview;
  return {
    people: [
      ["Users", count(people.users)],
      ["Sign-ups, 7 days", count(people.signUps7Days)],
      ["Sign-ups, 30 days", count(people.signUps30Days)],
      ["Active, 30 days", count(people.active30Days)],
      ["Active, 90 days", count(people.active90Days)],
    ],
    workspaces: [
      ...workspaces.plans.map(
        (plan) => [planLabel(plan.plan), count(plan.workspaces)] as const,
      ),
      ["Projects", count(workspaces.projects)],
      ["Publications", count(workspaces.publications)],
    ],
    builds: [
      ["Published", count(builds.published)],
      ["Failed", count(builds.failed)],
      ["Timed out", count(builds.timedOut)],
      ["Cancelled", count(builds.cancelled)],
      ["Superseded", count(builds.superseded)],
    ],
    billing: [
      ["Subscriptions", count(billing.subscriptions)],
      ["Editor seats", count(billing.editorSeats)],
      ["Collaborator seats", count(billing.collaboratorSeats)],
      ["Storage", bytes(billing.storedBytes)],
    ],
  };
}

/**
 * The totals while the overview is read: every label, and no value. The
 * plans are the catalogue's two, the form the answer most often takes.
 */
export const waitingTotals: OverviewTotals = overviewTotals({
  people: {
    users: 0,
    signUps7Days: 0,
    signUps30Days: 0,
    active30Days: 0,
    active90Days: 0,
  },
  workspaces: {
    plans: [
      { plan: "free", workspaces: 0 },
      { plan: "team", workspaces: 0 },
    ],
    projects: 0,
    publications: 0,
  },
  builds: { published: 0, failed: 0, timedOut: 0, cancelled: 0, superseded: 0 },
  billing: {
    subscriptions: 0,
    editorSeats: 0,
    collaboratorSeats: 0,
    storedBytes: 0,
  },
  history: [],
});
