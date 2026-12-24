/**
 * The rows of the pricing page's compare table: one column for each plan,
 * and the properties grouped as a component's props table groups its
 * sections. Each value states a fact of the plan catalogue and its agent
 * pools in `docs/protocol/cloud/billing.md`, of the plan gates in
 * `docs/protocol/cloud/billing-plan-gates.md`, of the pool rules in
 * `docs/protocol/cloud/agent-usage.md` or of the MIT-licensed Mokly CLI, in
 * the words of the site mockup `marketing-site/pricing`.
 */

import {
  AGENT_POOLS,
  dollars,
  minutes,
  PRIVATE_PROJECTS,
  TEAM_SEATS,
  TRIAL_LENGTH,
} from "./plan-facts.js";

/** One of the three plans, in the order the page draws them. */
export type PricingPlanKey = "openSource" | "free" | "team";

/** A compare column: the product line over the plan's name. */
export interface PricingColumn {
  readonly key: PricingPlanKey;
  readonly line: string;
  readonly plan: string;
}

/** The compare columns, one for each plan. */
export const PRICING_COLUMNS: readonly PricingColumn[] = [
  { key: "openSource", line: "Mokly CLI", plan: "Open source" },
  { key: "free", line: "Mokly Cloud", plan: "Free" },
  { key: "team", line: "Mokly Cloud", plan: "Team" },
];

/**
 * One plan's value in a row: `true` is included and `false` is not, a string
 * is the value as text, `token` is a value drawn as a token, such as a
 * project's visibility, and `lines` is a value of several lines with a note
 * under them.
 */
export type PricingValue =
  | boolean
  | string
  | { readonly token: string }
  | { readonly lines: readonly string[]; readonly note: string };

/** One property of the comparison, with an optional note under its name. */
export interface PricingRow {
  readonly label: string;
  readonly note?: string;
  readonly values: Readonly<Record<PricingPlanKey, PricingValue>>;
}

/**
 * A feature that the site can name before the product ships it, in the words
 * of the site's ahead rule.
 */
export type AheadFeature =
  "agent sessions" | "approvals" | "Claude" | "Codex" | "comments" | "presence";

/**
 * The ahead mark of a group whose plan claims the product does not offer yet,
 * with the features that its rows name. The page leaves a marked group out,
 * and the search of the go-live alignment pass finds the mark.
 */
export interface AheadMark {
  readonly features: readonly AheadFeature[];
  readonly status: "ahead";
}

/** A group of rows, as a props table groups its sections. */
export interface PricingGroup {
  readonly ahead?: AheadMark;
  readonly rows: readonly PricingRow[];
  readonly title: string;
}

/**
 * The Free and Team cells of a row that follows from whether each plan
 * permits private projects: `withPrivate` for a plan that permits them, and
 * `publicOnly` for a plan that does not.
 */
function privateProjectCells(
  withPrivate: PricingValue,
  publicOnly: PricingValue,
): Readonly<Record<"free" | "team", PricingValue>> {
  return {
    free: PRIVATE_PROJECTS.free ? withPrivate : publicOnly,
    team: PRIVATE_PROJECTS.team ? withPrivate : publicOnly,
  };
}

/**
 * Every group of the comparison, in reading order, marked ahead groups
 * included. The page draws the {@link publishedGroups} of this list.
 */
export const PRICING_GROUPS: readonly PricingGroup[] = [
  {
    rows: [
      {
        label: "Mokly CLI",
        note: "MIT license",
        values: { free: true, openSource: true, team: true },
      },
      {
        label: "Host the static catalogue anywhere",
        values: { free: true, openSource: true, team: true },
      },
    ],
    title: "Open source",
  },
  {
    rows: [
      {
        label: "Public projects",
        values: { free: "Unlimited", openSource: false, team: "Unlimited" },
      },
      {
        label: "Private projects",
        values: {
          openSource: false,
          ...privateProjectCells("Unlimited", false),
        },
      },
      {
        label: "New projects start",
        values: {
          free: { token: "public" },
          openSource: false,
          team: { token: "private" },
        },
      },
      {
        label: "Publish to a private project",
        values: { openSource: false, ...privateProjectCells(true, false) },
      },
      {
        label: "Cloud builds",
        values: {
          openSource: false,
          ...privateProjectCells("Every project", "Public only"),
        },
      },
    ],
    title: "Mokly Cloud",
  },
  {
    ahead: { features: ["agent sessions"], status: "ahead" },
    rows: [
      {
        label: "Agent sessions",
        values: {
          openSource: false,
          ...privateProjectCells("Every project", "Public projects"),
        },
      },
      {
        label: "Session minutes",
        values: {
          free: `${minutes(AGENT_POOLS.freeMinutes)} a month`,
          openSource: false,
          team: `${minutes(AGENT_POOLS.teamMinutesPerEditor)} a month per Editor`,
        },
      },
      {
        label: "Mokly credits",
        values: {
          free: `${dollars(AGENT_POOLS.trialCreditCents)} trial credit for each new account`,
          openSource: false,
          team: `${dollars(AGENT_POOLS.teamCreditsPerEditorCents)} a month per Editor`,
        },
      },
      {
        label: "Overage",
        values: {
          free: false,
          openSource: false,
          team: "List price, up to a limit you set",
        },
      },
      {
        label: "Your own model logins",
        values: { free: true, openSource: false, team: true },
      },
    ],
    title: "Agents",
  },
  {
    rows: [
      {
        label: "Seats",
        values: {
          free: "Unlimited",
          openSource: false,
          team: "Billed per seat",
        },
      },
      {
        label: "Invitations and project grants",
        values: { free: "Not limited", openSource: false, team: "Not limited" },
      },
    ],
    title: "People",
  },
  {
    rows: [
      {
        label: "Price",
        values: {
          free: "$0",
          openSource: "$0",
          team: {
            lines: TEAM_SEATS.map((seat) => `${seat.kind} ${seat.amount}`),
            note: "a month",
          },
        },
      },
      {
        label: "Trial",
        values: {
          free: false,
          openSource: false,
          team: `${TRIAL_LENGTH}, once per workspace`,
        },
      },
      {
        label: "Currency and tax",
        values: {
          free: false,
          openSource: false,
          team: "US dollars, before tax",
        },
      },
      {
        label: "Annual price",
        values: { free: false, openSource: false, team: "None" },
      },
    ],
    title: "Billing",
  },
];

/** The groups that the page draws: every group without an ahead mark. */
export function publishedGroups(
  groups: readonly PricingGroup[],
): readonly PricingGroup[] {
  return groups.filter(({ ahead }) => ahead === undefined);
}
