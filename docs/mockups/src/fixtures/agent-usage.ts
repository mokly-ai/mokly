import { billing, editorsInUse, money } from "./product-states";

/**
 * The amounts of the agent pools: what each plan includes each month and
 * what a Team overage minute costs. The Billing pane, the panel's credit
 * notices and the pricing page read them from this one object, so a change
 * of an amount changes this object alone.
 */
export const poolAmounts = {
  /** The session minutes that a Free workspace gets each calendar month. */
  freeMinutes: 300,
  /** The one trial credit of each new account, in USD cents. */
  trialCreditCents: 500,
  /** The session minutes that each Team Editor seat adds each month. */
  teamMinutesPerEditor: 1200,
  /** The Mokly credits that each Team Editor seat adds each month, in USD cents. */
  teamCreditsPerEditorCents: 800,
  /** The price of a Team session minute past the pool, in USD cents. */
  overageMinuteCents: 0.3,
} as const;

/** A price below a cent as the screens show it, such as `$0.003`. */
function subCent(cents: number): string {
  return "$" + (cents / 100).toFixed(3);
}

/** A count of minutes as the screens show it, such as `1,800`. */
const minutes = new Intl.NumberFormat("en-US");

/** The pool of the drawn Team workspace, which grows with each Editor seat. */
const teamPool = {
  minutes: poolAmounts.teamMinutesPerEditor * editorsInUse,
  creditsCents: poolAmounts.teamCreditsPerEditorCents * editorsInUse,
};

/**
 * The pools as the plans state them, in the words of the pricing page and
 * the Billing pane.
 */
export const poolFacts = {
  freeMinutes: minutes.format(poolAmounts.freeMinutes) + " a month",
  trialCredit:
    money(poolAmounts.trialCreditCents) + " trial credit for each new account",
  teamMinutes:
    minutes.format(poolAmounts.teamMinutesPerEditor) + " a month per Editor",
  teamCredits:
    money(poolAmounts.teamCreditsPerEditorCents) + " a month per Editor",
  overageMinute: subCent(poolAmounts.overageMinuteCents) + " a minute",
} as const;

/**
 * The calendar month that the drawings show, and the day that each pool
 * resets: a Free pool on the first of the next calendar month, and a Team
 * pool when its billing period renews.
 */
const month = { name: "September", freeResets: "1 Oct" } as const;

/**
 * A Team amount of the period, which the screens name by the day the
 * billing period renews, such as `$9.40 left until 15 Oct`.
 */
function untilRenewal(amount: string): string {
  return amount + " until " + billing.renews;
}

/** The Team credits that the drawings show as used, in USD cents. */
const teamCreditsUsedCents = 1460;

/** The credits left when the line turns low: a tenth of the month's credits. */
const lowCreditsCents = Math.round(teamPool.creditsCents / 10);

/** The overage limit that the drawn Team owner set, in USD cents. */
const overageLimitCents = 5000;

/** One pool's use as a Billing fact reads it: `1,140 of 3,600 used`. */
function used(part: string, whole: string): string {
  return part + " of " + whole + " used";
}

/**
 * What the drawn workspaces used this month. These are drawing data, not
 * plan amounts: the Team pool in normal use, in overage and at the overage
 * limit, and the Free pool.
 */
export const usage = {
  month: month.name,
  team: {
    resets: billing.renews,
    minutes: used(minutes.format(1140), minutes.format(teamPool.minutes)),
    credits: used(money(teamCreditsUsedCents), money(teamPool.creditsCents)),
    /** The credits left while a turn runs on them, and when they run low. */
    left: untilRenewal(
      money(teamPool.creditsCents - teamCreditsUsedCents) + " left",
    ),
    low: untilRenewal(money(lowCreditsCents) + " left"),
    limit: money(overageLimitCents),
    /** The limit as its field holds it, in whole US dollars. */
    limitField: String(overageLimitCents / 100),
    /**
     * The new limit that the owner typed and sent with Save limit, which the
     * field keeps while the write runs and after a refusal. Save limit sends
     * only an amount that differs from the stored limit.
     */
    limitTyped: "75",
    noOverage: money(0),
  },
  overage: {
    minutes: used(minutes.format(1460), minutes.format(teamPool.minutes)),
    credits: used(money(teamPool.creditsCents), money(teamPool.creditsCents)),
    spent: money(1240),
    /** The overage line of the panel's notice. */
    line: money(1240) + " of your " + money(overageLimitCents) + " limit",
    /** The overage once it reached the limit, as Billing's fact reads it. */
    atLimit:
      money(overageLimitCents) +
      " of your " +
      money(overageLimitCents) +
      " limit",
  },
  /**
   * A Team month whose overage is on hold: the Mokly credits are used up and
   * no overage is spent, so the turns on Mokly credits wait.
   */
  onHold: {
    minutes: used(minutes.format(1320), minutes.format(teamPool.minutes)),
    credits: used(money(teamPool.creditsCents), money(teamPool.creditsCents)),
    overage: untilRenewal(money(0)),
  },
  free: {
    resets: month.freeResets,
    /** What is left of Cal's own trial credit. */
    trialLeft: money(320) + " left",
    minutes: used(minutes.format(180), minutes.format(poolAmounts.freeMinutes)),
    spent: used(
      minutes.format(poolAmounts.freeMinutes),
      minutes.format(poolAmounts.freeMinutes),
    ),
  },
} as const;

/**
 * The panel's credit notices. A line over the composer says what a turn on
 * Mokly credits leaves. A workspace that gets no new sandbox time gets a
 * notice in the composer's place until sandbox time comes back: a Free
 * workspace whose minutes are spent until its pool resets, and a Team
 * workspace whose minutes are spent with no overage room until its billing
 * period renews.
 */
export const creditCopy = {
  inUse: "On Mokly credits · " + usage.team.left,
  low: "Mokly credits are low · " + usage.team.low,
  overage: "On overage · " + usage.overage.line,
  trial: "On your trial credit · " + usage.free.trialLeft,
  /**
   * The credit line after a turn on Mokly credits once a Team workspace's
   * Mokly credits and overage room are both used up, until its period
   * renews. It names no cause, because a trial and an overage price that
   * Stripe cannot bill also leave no overage room.
   */
  usedUp: "Mokly credits are used up until " + billing.renews,
  /**
   * The line of the notice that takes the composer's place when a Team
   * workspace reached its overage limit and no login of the member's own or
   * of the workspace's can run the next turn, until its period renews.
   */
  limit: "This workspace is at its overage limit until " + billing.renews + ".",
  spent: {
    title: "Sessions resume on " + usage.free.resets,
    detail:
      "This workspace used its " +
      minutes.format(poolAmounts.freeMinutes) +
      " session minutes for " +
      usage.month +
      ".",
    action: "Upgrade to Team",
    /** What a member who is not an owner reads in the action's place. */
    askOwner: billing.copy.askOwner,
  },
  /**
   * The Team notice names the day on which the billing period renews, and
   * the drawn Team pool's minutes with no month, because a Team period can
   * span two calendar months.
   */
  teamSpent: {
    title: "Sessions resume on " + usage.team.resets,
    detail:
      "This workspace used its " +
      minutes.format(teamPool.minutes) +
      " session minutes.",
    /**
     * Opens Billing at the pool, where an owner raises the overage limit, so
     * it is no upgrade: the limit notice's way to the pool says the same.
     */
    action: "Open billing",
    askOwner: "Ask an owner to raise the overage limit.",
  },
} as const;

/** The words of the agent pool in the Billing pane. */
export const poolCopy = {
  section: "Agents",
  minutes: "Session minutes",
  credits: "Mokly credits",
  overage: "Overage",
  resets: "Resets",
  limit: "Overage limit",
  limitFact: usage.team.limit + " a month",
  limitHelper:
    "Whole US dollars a month. Overage costs " +
    poolFacts.overageMinute +
    " and the list price of credits.",
  save: "Save limit",
  /** Save limit's working word while its write runs. */
  saving: "Saving…",
  /** What screen readers hear while Save limit's write runs. */
  savingHeard: billing.copy.savingLimit,
  /** The overage of a Team period, named by the day the period renews. */
  thisPeriod: untilRenewal,
  /**
   * The line under the overage limit for each cause that the billing read
   * gives when the period accepts no overage, the same for every reader.
   */
  overageUnavailable: {
    "deletion-started": billing.copy.overageDeletionStarted,
    "no-billing-period": billing.copy.overageNoBillingPeriod,
    "price-unverified": billing.copy.overagePriceUnverified,
    trial: billing.copy.overageTrial,
    "metered-item-unconfirmed": billing.copy.overageMeteredItemUnconfirmed,
  },
} as const;
