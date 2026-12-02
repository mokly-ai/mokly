import { billing, editorsInUse, money } from "./product-states";

/**
 * The amounts of the agent pools: what each plan includes each month and
 * what a Team overage minute costs. Every amount here is a placeholder until
 * the pools have their real amounts. The Billing pane, the panel's credit
 * notices and the pricing page read them from this one object, so the real
 * numbers change this object alone.
 */
export const poolAmounts = {
  /** The session minutes that a Free workspace gets each month. */
  freeMinutes: 300,
  /** The one trial credit of each new account, in USD cents. */
  trialCreditCents: 500,
  /** The session minutes that each Team Editor seat adds each month. */
  teamMinutesPerEditor: 600,
  /** The Mokly credits that each Team Editor seat adds each month, in USD cents. */
  teamCreditsPerEditorCents: 1000,
  /** The price of a Team session minute past the pool, in USD cents. */
  overageMinuteCents: 1,
} as const;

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
  overageMinute: money(poolAmounts.overageMinuteCents) + " a minute",
} as const;

/** The month that the drawings show, and the day its pools reset. */
const month = { name: "September", resets: "1 Oct" } as const;

/** The overage limit that the drawn Team owner set, in USD cents. */
const overageLimitCents = 5000;

/** One pool's use as a Billing fact reads it: `1,140 of 1,800 used`. */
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
  resets: month.resets,
  team: {
    minutes: used(minutes.format(1140), minutes.format(teamPool.minutes)),
    credits: used(money(2140), money(teamPool.creditsCents)),
    /** The credits left while a turn runs on them, and when they run low. */
    left: money(860) + " left this month",
    low: money(180) + " left this month",
    limit: money(overageLimitCents),
    /** The limit as its field holds it, in whole US dollars. */
    limitField: String(overageLimitCents / 100),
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
  free: {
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
 * Mokly credits leaves; a Free workspace whose minutes are spent gets a
 * notice in the composer's place until its pool resets.
 */
export const creditCopy = {
  inUse: "On Mokly credits · " + usage.team.left,
  low: "Mokly credits are low · " + usage.team.low,
  overage: "On overage · " + usage.overage.line,
  trial: "On your trial credit · " + usage.free.trialLeft,
  /**
   * The line of the notice that takes the composer's place when a Team
   * workspace reached its overage limit and no login of the member's own or
   * of the workspace's can run the next turn.
   */
  limit: "This workspace reached its overage limit for " + usage.month + ".",
  spent: {
    title: "Sessions resume on " + usage.resets,
    detail:
      "This workspace used its " +
      minutes.format(poolAmounts.freeMinutes) +
      " session minutes for " +
      usage.month +
      ".",
    action: "Upgrade to Team",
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
    "US dollars a month. Overage costs " +
    poolFacts.overageMinute +
    " and the list price of credits.",
  save: "Save limit",
  /** Save limit's working word while its write runs. */
  saving: "Saving…",
  /** What screen readers hear while Save limit's write runs. */
  savingHeard: billing.copy.savingLimit,
  thisMonth: (amount: string) => amount + " this month",
} as const;
