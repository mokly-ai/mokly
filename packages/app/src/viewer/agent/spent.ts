import { day, utcDay } from "../../settings/panes/billing-facts";
import { count } from "../../settings/panes/billing-pool-facts";

import { noticeCopy } from "./copy";
import type { Spent } from "./state";

const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * The calendar month whose minutes a Free pool spent: the month before the
 * pool's reset, which is midnight UTC on the first of the next month.
 */
function spentMonth(resetsAt: string): string | undefined {
  const reset = new Date(resetsAt);
  if (Number.isNaN(reset.getTime())) return undefined;
  return monthNames[(reset.getUTCMonth() + 11) % 12];
}

/**
 * The words of the spent notice, as `agent-usage-notices.md` gives them. A
 * Free pool names the UTC day of its reset and the month that it spent; a
 * Team pool names the day on which its billing period renews, in the
 * reader's own time zone, and no month, because a Team period can span two
 * calendar months. A reader who is not an owner reads the sentence that asks
 * an owner after the line.
 */
export function spentWords(
  spent: Spent,
  owner: boolean,
): { title: string; detail: string; action: string | undefined } {
  const copy = noticeCopy.spent;
  const free = spent.plan === "free";
  const date = (free ? utcDay(spent.resetsAt) : day(spent.resetsAt)) ?? "";
  const minutes = count(spent.minutes);
  const month = spentMonth(spent.resetsAt) ?? "";
  const line = free ? copy.free(minutes, month) : copy.team(minutes);
  const ask = free ? copy.askOwnerFree : copy.askOwnerTeam;
  return {
    title: copy.title(date),
    detail: owner ? line : `${line} ${ask}`,
    action: owner ? (free ? copy.upgrade : copy.openBilling) : undefined,
  };
}
