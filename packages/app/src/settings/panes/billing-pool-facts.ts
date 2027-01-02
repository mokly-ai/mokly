import { day, utcDay } from "../../api/labels";
import type { AgentPool } from "../../api/types";

import { money } from "./billing-facts";

/** The words of the agent pool in the Billing pane, from `billing.md`. */
export const poolCopy = {
  section: "Agents",
  minutes: "Session minutes",
  credits: "Mokly credits",
  overage: "Overage",
  resets: "Resets",
  limit: "Overage limit",
} as const;

/** Why a period accepts no overage, as the billing read names it. */
type OverageUnavailable = NonNullable<AgentPool["overageUnavailable"]>;

/**
 * The line under the overage limit for each cause, from `billing.md`, the
 * same for every reader. A cause of the read's type with no words here fails
 * the typecheck.
 */
const onHoldCopy: Readonly<Record<OverageUnavailable, string>> = {
  "deletion-started":
    "Overage stopped when an owner started to delete this workspace.",
  "no-billing-period":
    "Overage is on hold until Mokly can confirm this workspace’s billing period.",
  "price-unverified":
    "Overage is on hold until Mokly confirms its overage billing.",
  trial: "Overage is on hold until the trial ends.",
  "metered-item-unconfirmed":
    "Overage is on hold until Mokly sets it up for this workspace.",
};

/**
 * The line that says why the period accepts no overage, when the read names
 * a cause that this build knows. A read without the field, from a period that
 * accepts overage or from an API of the earlier release, has none, and so
 * has a cause that only a later API sends.
 */
export function onHoldLine(pool: AgentPool): string | undefined {
  const cause = pool.overageUnavailable;
  return cause !== undefined && Object.hasOwn(onHoldCopy, cause)
    ? onHoldCopy[cause]
    : undefined;
}

/**
 * A count as the pane shows it, with a comma between each three digits, such
 * as `1,140`. Written out rather than taken from a locale formatter, as `day`
 * is, so the same pool reads the same way wherever the product is built.
 */
export function count(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

/** One part of the pool as a fact reads it: `1,140 of 3,600 used`. */
function used(part: string, whole: string): string {
  return part + " of " + whole + " used";
}

/**
 * A price below a cent, from the thousandths of a US cent that Mokly answers,
 * as the pane shows it: `$0.003` for 300. The digits are cut from the whole
 * number, so no rounding of a fraction can change the price, and the pane
 * shows at least three decimals, as the plans state the price.
 */
export function minutePrice(millicents: number): string {
  const dollars = Math.floor(millicents / 100_000);
  const fraction = String(millicents % 100_000)
    .padStart(5, "0")
    .replace(/0+$/, "")
    .padEnd(3, "0");
  return "$" + dollars + "." + fraction;
}

/**
 * The day the pool resets. A Team pool resets when its billing period renews,
 * so its day is read in the reader's own time zone, as the plan's Renews fact
 * is. A Free pool resets at midnight UTC on the first of the calendar month,
 * so its day is the UTC day, which is the first wherever the reader is.
 */
export function resetDay(pool: AgentPool): string | undefined {
  return pool.plan === "team" ? day(pool.resetsAt) : utcDay(pool.resetsAt);
}

/**
 * The overage of a Team period. Once the overage reached a limit that an
 * owner chose, the fact says so in the words of the panel's overage line,
 * because turns on Mokly credits then wait. Otherwise it names the period by
 * the day it renews. The read says which one holds, because `spent` is rounded
 * up, so it can equal the limit while room is left. A read without the fact,
 * as from an API of the earlier release, has not reached the limit.
 */
function overageFact(
  pool: AgentPool,
  spent: number,
  resets: string | undefined,
): string {
  if (pool.overageLimitReached) {
    return (
      money(spent) + " of your " + money(pool.overageLimitCents ?? 0) + " limit"
    );
  }
  return resets ? money(spent) + " until " + resets : money(spent);
}

/**
 * The pool's facts. Team has session minutes, Mokly credits, the overage and
 * the reset; Free has minutes and no monthly credits, so it shows the minutes
 * and the reset alone. A fact whose amount the read does not carry is left
 * out rather than drawn without one.
 */
export function poolRows(
  pool: AgentPool,
): readonly (readonly [string, string])[] {
  const resets = resetDay(pool);
  const rows: (readonly [string, string])[] = [
    [
      poolCopy.minutes,
      used(count(pool.minutesUsed), count(pool.minutesIncluded)),
    ],
  ];
  if (pool.plan === "team") {
    if (pool.creditsUsedCents !== null && pool.creditsIncludedCents !== null) {
      rows.push([
        poolCopy.credits,
        used(money(pool.creditsUsedCents), money(pool.creditsIncludedCents)),
      ]);
    }
    if (pool.overageSpentCents !== null) {
      rows.push([
        poolCopy.overage,
        overageFact(pool, pool.overageSpentCents, resets),
      ]);
    }
  }
  if (resets) rows.push([poolCopy.resets, resets]);
  return rows;
}

/** The saved limit in whole US dollars, as the owner's field holds it. */
export function limitDollars(pool: AgentPool): string {
  return String((pool.overageLimitCents ?? 0) / 100);
}

/** The limit as an admin reads it: `$50 a month`. */
export function limitFact(pool: AgentPool): string {
  return money(pool.overageLimitCents ?? 0) + " a month";
}

/**
 * The limit field's helper, with the overage minute price that the read
 * carries. A read with no price says only what the field takes, because the
 * pane never states a price of its own.
 */
export function limitHelper(pool: AgentPool): string {
  const unit = "Whole US dollars a month.";
  if (pool.overageMinuteMillicents === null) return unit;
  return (
    unit +
    " Overage costs " +
    minutePrice(pool.overageMinuteMillicents) +
    " a minute and the list price of credits."
  );
}

/** The largest limit, in whole US dollars, that the write accepts. */
const largestLimit = 2_147_483_647;

/**
 * The usual typings of a whole amount: a leading `$`, commas only between
 * groups of three digits, and a fraction of exactly `.00`. No separator that
 * passes can change the amount, so `50,00` and `1.000` do not pass.
 */
const wholeAmount = /^\$?(\d{1,3}(?:,\d{3})+|\d+)(?:\.00)?$/;

/**
 * The limit the reader typed, in whole US dollars, when the write accepts
 * it: a whole amount within the write's range. Anything else is nothing to
 * send.
 */
export function typedLimit(text: string): number | undefined {
  const digits = wholeAmount.exec(text.trim())?.[1];
  if (digits === undefined) return undefined;
  const value = Number(digits.replace(/,/g, ""));
  return value <= largestLimit ? value : undefined;
}
