import { pullRequest } from "./publications";

/**
 * The people who read the project beside Cal, the reader of every viewer
 * drawing, as the viewer's presence draws them. Each is a member of the
 * workspace. Presence is not stored: a person shows while one of their tabs
 * has the project open, and the bar groups a person's tabs into one avatar.
 */

/**
 * One of the eight people roles of the Canvas palette. The product derives a
 * person's colour from their user ID, so two people can share one. The seven
 * others here draw in seven colours, and Cal's own avatar keeps the eighth,
 * pink, so the drawings show every people colour.
 */
export type PersonColor =
  "pink" | "blue" | "orange" | "violet" | "cyan" | "red" | "yellow" | "fuchsia";

/** One person who has the project open now. */
export interface PresencePerson {
  /** The person's key in instance keys, unique among the people here. */
  key: string;
  /** Their display name, which the account names them by. */
  name: string;
  initials: string;
  color: PersonColor;
  /** The screen that they look at, as its catalogue row names it. */
  screen: string;
  /**
   * The reference that they read, as the compact bar names it, when it is
   * not the branch of the drawings.
   */
  reference?: string;
}

const maya: PresencePerson = {
  key: "maya",
  name: "Maya Chen",
  initials: "MC",
  color: "blue",
  screen: "Home",
};

const sam: PresencePerson = {
  key: "sam",
  name: "Sam",
  initials: "S",
  color: "orange",
  screen: "Pricing",
};

/** Alex reads the pull request, so their place names it. */
const alex: PresencePerson = {
  key: "alex",
  name: "Alex",
  initials: "A",
  color: "violet",
  screen: "Home",
  reference: pullRequest.number,
};

const priya: PresencePerson = {
  key: "priya",
  name: "Priya Shah",
  initials: "PS",
  color: "fuchsia",
  screen: "Checkout",
};

const jordan: PresencePerson = {
  key: "jordan",
  name: "Jordan Lee",
  initials: "JL",
  color: "yellow",
  screen: "Home",
};

const noor: PresencePerson = {
  key: "noor",
  name: "Noor Haddad",
  initials: "NH",
  color: "red",
  screen: "Account",
};

const tomas: PresencePerson = {
  key: "tomas",
  name: "Tomás Ruiz",
  initials: "TR",
  color: "cyan",
  screen: "Pricing",
};

/** Two people: Cal and Maya Chen, who looks at the same screen. */
export const twoPeople: readonly PresencePerson[] = [maya];

/**
 * Many people: seven others, in the order in which they arrived, more than
 * the full bar's stack draws.
 */
export const manyPeople: readonly PresencePerson[] = [
  maya,
  sam,
  alex,
  priya,
  jordan,
  noor,
  tomas,
];

/**
 * The person whose menu the drawings open under their avatar and whom the
 * following drawing follows: Alex, on the pull request, so Go to and Follow
 * both move the reader to another publication.
 */
export const menuPerson: PresencePerson = alex;

/**
 * The person whose menu a row of the list opens in the list's place: Jordan
 * Lee, whom the full bar's stack has no room for, at Home on the branch.
 */
export const listedPerson: PresencePerson = jordan;
