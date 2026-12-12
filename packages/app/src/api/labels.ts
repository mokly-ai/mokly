import type {
  AgentLoginKind,
  Installation,
  Plan,
  User,
  Visibility,
} from "./types";

/**
 * The name a reader has set, when they have set one.
 *
 * Every account is created by email and starts with that address as its
 * display name, so a name that is empty or still the address is no name at
 * all; a reader without one is called by their address wherever they are
 * named, and a reader with one is called by it alone.
 */
export function displayName(user: User): string | undefined {
  const name = user.name.trim();
  return name.length > 0 && name !== user.email ? name : undefined;
}

/** How a project's visibility reads in the product's own words. */
export function visibilityLabel(visibility: Visibility): string {
  return visibility === "public" ? "Public" : "Private";
}

/** How a role reads in the product's own words. */
export function roleLabel(role: string): string {
  return role.charAt(0).toUpperCase() + role.slice(1);
}

/** How a plan reads in the product's own words. */
export function planLabel(plan: Plan): string {
  return plan === "team" ? "Team" : "Free";
}

const months = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * One instant as a day the reader recognises, in their own time zone. Written
 * out rather than taken from a locale formatter, so the same instant reads the
 * same way wherever the product is built and whatever ICU data it finds.
 */
export function day(instant: string): string | undefined {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.getDate() + " " + months[date.getMonth()];
}

/**
 * One instant as its day in UTC, for a boundary that Mokly sets in UTC rather
 * than one the reader's own day decides, such as the first of a calendar
 * month at midnight UTC.
 */
export function utcDay(instant: string): string | undefined {
  const date = new Date(instant);
  if (Number.isNaN(date.getTime())) return undefined;
  return date.getUTCDate() + " " + months[date.getUTCMonth()];
}

/**
 * One instant as a day seen from `now`: `today`, a day of this year, or a day
 * with its year, so a key that ends next year never reads as ending this year.
 */
export function dayFrom(instant: string, now: Date): string | undefined {
  const date = new Date(instant);
  const named = day(instant);
  if (named === undefined) return undefined;
  if (date.toDateString() === now.toDateString()) return "today";
  return date.getFullYear() === now.getFullYear()
    ? named
    : named + " " + date.getFullYear();
}

/** How the kind of GitHub account an installation sits on reads. */
export const accountKindLabels = {
  user: "Personal",
  organization: "Organization",
} as const satisfies Record<Installation["accountKind"], string>;

/**
 * How each kind of agent login reads, which is all that a pane shows of a
 * login and what the Connect modal offers. Keyed by every kind, so a kind the
 * API adds fails to compile until it has words.
 */
export const loginKindLabels = {
  subscription: "Subscription",
  "api-key": "API key",
  endpoint: "Own endpoint",
} as const satisfies Record<AgentLoginKind, string>;

/**
 * What an account adds to its name where its state is read in passing. A
 * connected account needs no word; a suspended one says so, because only
 * GitHub clears it. Keyed by every state, so a state the API adds fails to
 * compile until it has words rather than reading as connected.
 */
const accountStateSuffix = {
  connected: "",
  suspended: " · Suspended",
} as const satisfies Record<Installation["state"], string>;

/**
 * What the Workspace pane's GitHub accounts fact reads: every account the
 * workspace binds, in the list's order, a suspended one saying so, or "None"
 * with nothing bound.
 */
export function githubAccountsLabel(
  installations: readonly Installation[],
): string {
  if (installations.length === 0) return "None";
  return installations
    .map(
      (installation) =>
        installation.account + accountStateSuffix[installation.state],
    )
    .join(", ");
}

/**
 * What a free workspace's next project will be, said where the project is
 * about to be made and where the workspace's own projects are listed.
 *
 * One sentence in one place, because two screens say it: the repository step
 * and the Workspace pane. A copy in each would let one drift away from the
 * plan the other describes.
 */
export const publicOnFree = "Projects are public on the free plan.";

/**
 * What everyone who cannot start Checkout is told instead. Only an owner has
 * the way on, so the rest are given the one thing they can do about it; the
 * project pane and the viewer stage both say it, so it is written once.
 */
export const askAnOwnerToUpgrade = "Ask an owner to upgrade to Team.";

/** What a billing reader without the owner action is told. */
export const ownerManagesBilling = "An owner manages billing.";

/**
 * What a project that cannot build says where a build control would be: in
 * the project pane in place of the Automatic builds switch, and beside a
 * build request the API refused with `builds-unavailable`. Both name the way
 * this project publishes, so one sentence serves both.
 */
export const publishesFromCi = "This project publishes from CI.";
