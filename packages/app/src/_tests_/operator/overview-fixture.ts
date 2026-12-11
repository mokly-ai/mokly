import type { OperatorOverview } from "../../api/types";

/**
 * One stored day. The series the tiles and the trends read differ between
 * days; builds, projects and publications are the same on each.
 */
export function day(
  date: string,
  users: number,
  signUps: number,
  active30Days: number,
  workspaces: number,
  storedBytes: number,
) {
  return {
    day: date,
    users,
    signUps,
    builds: 151,
    active30Days,
    workspaces,
    projects: 731,
    publications: 18204,
    storedBytes,
  };
}

/**
 * The overview the operator reads, counted at the read, with three stored
 * days: the newest, the day 7 days before it and the day 30 days before it.
 */
export const overview: OperatorOverview = {
  people: {
    users: 1284,
    signUps7Days: 37,
    signUps30Days: 142,
    active30Days: 611,
    active90Days: 903,
  },
  workspaces: {
    plans: [
      { plan: "free", workspaces: 402 },
      { plan: "team", workspaces: 58 },
    ],
    projects: 731,
    publications: 18204,
  },
  builds: {
    published: 3912,
    failed: 287,
    timedOut: 14,
    cancelled: 96,
    superseded: 641,
  },
  billing: {
    subscriptions: 58,
    editorSeats: 214,
    collaboratorSeats: 97,
    storedBytes: 412_600_000_000,
  },
  history: [
    day("2026-09-15", 1284, 6, 611, 460, 412_600_000_000),
    day("2026-09-08", 1247, 9, 598, 455, 405_000_000_000),
    day("2026-08-16", 1190, 4, 580, 470, 400_000_000_000),
  ],
};
