/**
 * The overview's stored daily history: the 90 newest UTC days that the daily
 * job counted, oldest first, from 17 Jun to 14 Sep 2026. The job counts the
 * day before its run, so on 15 Sep, the day every drawing is read on, the
 * newest stored day is 14 Sep. Mockup data only.
 *
 * The series are computed with integer arithmetic, never a clock or a random
 * value: sign-ups and builds follow a working week with quiet weekends, and
 * every total grows gently from the sums of the days before it.
 */

/** How many days the overview's history holds. */
export const historyLength = 90;

/** One stored day, as the overview reads it. */
export interface HistoryDay {
  /** The day as a table row and a chart axis say it, such as "14 Sep". */
  day: string;
  users: number;
  signUps: number;
  builds: number;
  active: number;
  workspaces: number;
  projects: number;
  publications: number;
  /** The stored blob bytes at the end of the day, in tenths of a gigabyte. */
  storage: number;
}

/** The days of each month the history crosses, from June. */
const months = [
  ["Jun", 30],
  ["Jul", 31],
  ["Aug", 31],
  ["Sep", 30],
] as const;

/** The label of the day `offset` days after 17 Jun. */
function dayLabel(offset: number): string {
  let day = 17 + offset;
  for (const [name, length] of months) {
    if (day <= length) return day + " " + name;
    day -= length;
  }
  return day + " Oct";
}

/** 17 Jun 2026 is a Wednesday: the weekday of an offset, Monday first. */
function weekday(offset: number): number {
  return (offset + 2) % 7;
}

/** A small, fixed variation of one series on one day, from -spread to spread. */
function wobble(offset: number, salt: number, spread: number): number {
  return (((offset + 3) * (salt + 7) * 7919) % (2 * spread + 1)) - spread;
}

/** Sign-ups of one day: a weekday rhythm over a gently rising base. */
function signUpsOn(offset: number): number {
  const base = 3 + Math.floor(offset / 30);
  const weekend = weekday(offset) >= 5;
  return Math.max(0, (weekend ? 1 : base) + wobble(offset, 1, weekend ? 1 : 2));
}

/** Builds that ended on one day: busy weekdays and quiet weekends. */
function buildsOn(offset: number): number {
  return weekday(offset) >= 5
    ? 38 + wobble(offset, 2, 9)
    : 150 + Math.floor(offset / 3) + wobble(offset, 3, 18);
}

/** The values each series ends at on 14 Sep, its newest stored day. */
const newest = {
  users: 1278,
  workspaces: 459,
  projects: 729,
  publications: 18071,
  storage: 4110,
};

/** One series as a running total that ends at its newest value. */
function runningTotal(steps: readonly number[], end: number): number[] {
  const total = steps.reduce((sum, step) => sum + step, 0);
  let value = end - total;
  return steps.map((step) => (value += step));
}

const offsets = Array.from({ length: historyLength }, (_, index) => index);
const signUps = offsets.map(signUpsOn);
const builds = offsets.map(buildsOn);
const users = runningTotal(signUps, newest.users);
const workspaces = runningTotal(
  offsets.map((offset) =>
    weekday(offset) >= 5 ? 0 : offset % 3 === 0 ? 2 : 1,
  ),
  newest.workspaces,
);
const projects = runningTotal(
  offsets.map((offset) =>
    weekday(offset) >= 5 ? 0 : 1 + (offset % 4 === 0 ? 1 : 0),
  ),
  newest.projects,
);
const publications = runningTotal(
  builds.map((count) => Math.round((count * 62) / 100)),
  newest.publications,
);
const storage = runningTotal(
  offsets.map((offset) => 4 + (weekday(offset) >= 5 ? 0 : 1)),
  newest.storage,
);

/** The 90 stored days, oldest first. */
export const history: readonly HistoryDay[] = offsets.map((offset) => ({
  day: dayLabel(offset),
  users: users[offset],
  signUps: signUps[offset],
  builds: builds[offset],
  active: Math.round((users[offset] * 475) / 1000) + wobble(offset, 4, 3) - 3,
  workspaces: workspaces[offset],
  projects: projects[offset],
  publications: publications[offset],
  storage: storage[offset],
}));

/** The newest stored day, and the days 7 and 30 before it. */
export const newestDay = history[historyLength - 1];
export const weekBefore = history[historyLength - 8];
export const monthBefore = history[historyLength - 31];

/** The sum of one series over the newest `days` stored days. */
export function lastDays(key: "signUps" | "builds", days: number): number {
  return history
    .slice(historyLength - days)
    .reduce((sum, row) => sum + row[key], 0);
}
