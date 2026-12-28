import type { PresenceLocation, PresenceView } from "../api/types";
import { newNavigation } from "../navigation/navigation-id";

import type { Person } from "./people";
import { samePlace, sameScreens, shownPlace } from "./place";
import type { ReaderPlace } from "./place";

/**
 * How long Follow waits for a person whose tabs all left the reader's list:
 * the live presence contract's expiry of a connection without a heartbeat.
 */
export const absenceMs = 30_000;

/** A place that Follow opens, and the navigation that opens it. */
export interface Opening {
  location: PresenceLocation;
  navigation: string;
}

/** Open a place as a navigation of its own. */
export function openingOf(location: PresenceLocation): Opening {
  return { location, navigation: newNavigation() };
}

/** Whom the reader follows, and how far the reader's view has caught up. */
export type Follow =
  | { kind: "off" }
  | {
      kind: "on";
      /** The user ID of the person whom the reader follows. */
      leader: string;
      /**
       * The person's name as their tabs last gave it, which the bar shows
       * while the reader's list holds no tab of theirs.
       */
      name: string;
      /** Whether the reader's list is old, so nothing moves before the next one. */
      paused: boolean;
      /** Whether the reader's list holds no tab of the person, so nothing moves. */
      absent: boolean;
      /** The places that Follow opened and the reader's page has not shown. */
      opening: readonly Opening[];
      /**
       * Whether the reader opened the page that their tab is on, and its place
       * has not shown.
       */
      own: boolean;
      /** The newest place that Follow opened while no page could open it. */
      queued: Opening | undefined;
      /** Whether the person's view waits for the reader's stage to show it. */
      waiting: boolean;
    };

export type Following = Extract<Follow, { kind: "on" }>;

export const notFollowing: Follow = { kind: "off" };

/** The reader's side: their place, and whether their stage shows a section. */
export interface ReaderSide {
  /** Undefined while the page resolves. */
  place: ReaderPlace | undefined;
  /** The navigation that brought the reader to the page. */
  navigation: string | undefined;
  /** Whether the stage reported a section since the reader's place changed. */
  section: boolean;
}

/** What Follow asks the host to do. */
export type FollowCommand =
  ({ kind: "navigate" } & Opening) | { kind: "view"; view: PresenceView };

export interface FollowStep {
  follow: Follow;
  commands: FollowCommand[];
}

export const unchanged = (follow: Follow): FollowStep => ({
  follow,
  commands: [],
});

/** The person's view, when it is a view of their place. */
function placeView(leader: Person): PresenceView | undefined {
  const { location, view } = leader;
  return location && view && sameScreens(location, view.frame)
    ? view
    : undefined;
}

/**
 * Keep the reader in step with the person: open the person's place when the
 * reader is elsewhere and Follow has not opened it yet, then set the person's
 * view once the reader's stage shows a section of it. A person whose page
 * shows no screens moves nothing until it shows them.
 */
export function catchUp(
  follow: Following,
  leader: Person,
  reader: ReaderSide,
): FollowStep {
  const place = leader.location;
  if (!place) return unchanged(follow);
  const here = shownPlace(reader.place);
  if (!here || !samePlace(here, place)) {
    const last = follow.opening.at(-1);
    if (last && samePlace(last.location, place))
      return unchanged({ ...follow, waiting: true });
    const next = openingOf(place);
    return {
      follow: { ...follow, opening: [...follow.opening, next], waiting: true },
      commands: [{ kind: "navigate", ...next }],
    };
  }
  const view = placeView(leader);
  if (!view || !reader.section)
    return unchanged({ ...follow, waiting: view !== undefined });
  return {
    follow: { ...follow, waiting: false },
    commands: [{ kind: "view", view }],
  };
}

/**
 * Catch up, unless the reader's page resolves an address that Follow did not
 * open. The reader can have opened that page, so the person's move waits until
 * the page reports its place, and `readerMoved` then decides.
 */
function keepUp(
  follow: Following,
  leader: Person,
  reader: ReaderSide,
): FollowStep {
  return reader.place === undefined &&
    (follow.own || follow.opening.length === 0)
    ? unchanged(follow)
    : catchUp(follow, leader, reader);
}

/**
 * Follow a person: go to their place, then keep in step with them. While the
 * reader's list is `old`, from before the open socket's first list, Follow
 * starts paused, and that list moves the reader.
 */
export function startFollow(
  leader: Person,
  reader: ReaderSide,
  old: boolean,
): FollowStep {
  const follow: Following = {
    kind: "on",
    leader: leader.id,
    name: leader.name,
    paused: old,
    absent: false,
    opening: [],
    own: false,
    queued: undefined,
    waiting: false,
  };
  return old ? unchanged(follow) : catchUp(follow, leader, reader);
}

/**
 * The person's tabs changed. While the reader's list holds no tab of the
 * person, Follow waits for one. Otherwise the reader goes to the person's new
 * place, or takes their new view, and Follow keeps the name of their tab.
 * Nothing moves while the reader's socket reconnects.
 */
export function leaderMoved(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
): FollowStep {
  if (follow.kind === "off" || follow.paused) return unchanged(follow);
  if (!leader) return unchanged({ ...follow, absent: true });
  const back = { ...follow, name: leader.name, absent: false };
  return keepUp(back, leader, reader);
}

/**
 * The reader's stage reported its view. A view that the reader moved stops
 * following. The first section that the stage shows at the person's place
 * takes the person's view.
 */
export function stageMoved(
  follow: Follow,
  event: { shows: boolean; reader: boolean },
  leader: Person | undefined,
  reader: ReaderSide,
): FollowStep {
  if (follow.kind === "off") return unchanged(follow);
  if (event.reader) return unchanged(notFollowing);
  if (!event.shows || !follow.waiting || follow.paused || !leader)
    return unchanged(follow);
  return keepUp(follow, leader, reader);
}

/** The reader's socket closed: following pauses until it opens again. */
export function socketDown(follow: Follow): Follow {
  return follow.kind === "on" ? { ...follow, paused: true } : follow;
}

/**
 * The first list after the reader's socket opened again. Following resumes
 * at once when the list holds the person, and it waits for the person when it
 * does not.
 */
export function socketBack(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
): FollowStep {
  if (follow.kind === "off" || !follow.paused) return unchanged(follow);
  const back = { ...follow, paused: false };
  if (!leader) return unchanged({ ...back, absent: true });
  return keepUp({ ...back, name: leader.name, absent: false }, leader, reader);
}

/**
 * Whether Follow waits for a tab of the person while the reader's socket is
 * open. The wait ends after `absenceMs`.
 */
export function waitsForLeader(follow: Follow): boolean {
  return follow.kind === "on" && follow.absent && !follow.paused;
}

/** The wait for the person ended with no tab of theirs: following stops. */
export function absenceEnded(follow: Follow): Follow {
  return waitsForLeader(follow) ? notFollowing : follow;
}

/** No page can open a place now: Follow keeps the newest for the next page. */
export function queue(follow: Follow, opening: Opening): Follow {
  return follow.kind === "on" ? { ...follow, queued: opening } : follow;
}

/** A page attached: it opens the place that Follow keeps for it. */
export function attached(follow: Follow): FollowStep {
  if (follow.kind === "off" || follow.queued === undefined)
    return unchanged(follow);
  return {
    follow: { ...follow, queued: undefined },
    commands: [{ kind: "navigate", ...follow.queued }],
  };
}
