/**
 * The plan facts that the pricing page states. From the plan catalogue of
 * `docs/protocol/cloud/billing.md`: Team's two monthly seat prices in USD
 * cents, the trial length in days, the currency and the agent pools. From
 * the plan gates of `docs/protocol/cloud/billing-plan-gates.md`: which plans
 * permit private projects. The page shows them in reader words, such as
 * `$20`, `1,200` or `7-day`, which this module derives, so each fact is
 * written once. `tests/pricing.test.ts` holds the catalogue facts equal to
 * the verified catalogue in `crates/mkc-domain/src/billing.rs`.
 */

/** The currency of every price, as the plan catalogue names it. */
export const CURRENCY = "usd";

/** Team's monthly price of each seat kind, in USD cents before tax. */
export const SEAT_PRICES_CENTS = {
  collaborator: 500,
  editor: 2000,
} as const;

/** The length of Team's trial in days. A workspace has one trial. */
export const TRIAL_DAYS = 7;

/**
 * The agent pools that the page states: a Free workspace's session minutes
 * each calendar month, the trial credit that each new account gets once, in
 * USD cents, and the session minutes and the Mokly credits, in USD cents,
 * that each Team Editor seat adds each billing period. The page states Team's
 * overage as the list price, so this module keeps no overage minute price.
 */
export const AGENT_POOLS = {
  freeMinutes: 300,
  teamCreditsPerEditorCents: 800,
  teamMinutesPerEditor: 1200,
  trialCreditCents: 500,
} as const;

const PRICE = new Intl.NumberFormat("en-US", {
  currency: CURRENCY,
  style: "currency",
  trailingZeroDisplay: "stripIfInteger",
});

/**
 * Whether each cloud plan permits private projects, from the plan gates of
 * `docs/protocol/cloud/billing-plan-gates.md`: Team does, and Free refuses
 * each write that a private project needs. The comparison derives its Private
 * projects, Publish to a private project, Cloud builds and Agent sessions
 * cells from this one fact.
 */
export const PRIVATE_PROJECTS = { free: false, team: true } as const;

/** A price in USD cents as the page shows it: `$20`, or `$19.99` with cents. */
export function dollars(cents: number): string {
  return PRICE.format(cents / 100);
}

const COUNT = new Intl.NumberFormat("en-US");

/** A count of minutes as the page shows it: `300`, or `1,200` with a comma. */
export function minutes(count: number): string {
  return COUNT.format(count);
}

const ONE_DAY = new Intl.PluralRules("en-US").select(TRIAL_DAYS) === "one";

/** The trial length before a noun, as in `Start a 7-day trial`. */
export const TRIAL_SPAN = `${TRIAL_DAYS}-day`;

/** The trial length on its own, as in `7 days, once per workspace`. */
export const TRIAL_LENGTH = `${TRIAL_DAYS} ${ONE_DAY ? "day" : "days"}`;

/** One of Team's seat kinds: its monthly price and the roles that hold it. */
export interface TeamSeat {
  readonly amount: string;
  readonly holders: string;
  readonly kind: string;
}

/**
 * Team's seat kinds in the order the page lists them. `holders` names the
 * roles that hold the seat, in the words of the Plans and billing page.
 */
export const TEAM_SEATS: readonly TeamSeat[] = [
  {
    amount: dollars(SEAT_PRICES_CENTS.editor),
    holders: "Owners, admins and members",
    kind: "Editor",
  },
  {
    amount: dollars(SEAT_PRICES_CENTS.collaborator),
    holders: "Reviewers",
    kind: "Collaborator",
  },
];
