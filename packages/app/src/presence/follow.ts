import type { PresenceLocation, PresenceView } from "../api/types";

import type { Person } from "./people";
import { samePlace, sameScreens, shownPlace } from "./place";
import type { ReaderPlace } from "./place";

/**
 * How long Follow waits for a person whose tabs all left the reader's list:
 * the live presence contract's expiry of a connection without a heartbeat.
 */
export const absenceMs = 30_000;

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
      opening: readonly PresenceLocation[];
      /** The newest place that Follow opened while no page could open it. */
      queued: PresenceLocation | undefined;
      /** Whether the person's view waits for the reader's stage to show it. */
      waiting: boolean;
    };

type Following = Extract<Follow, { kind: "on" }>;

export const notFollowing: Follow = { kind: "off" };

/** The reader's side: their place, and whether their stage shows a section. */
export interface ReaderSide {
  /** Undefined while the page resolves. */
  place: ReaderPlace | undefined;
  /** Whether the stage reported a section since the reader's place changed. */
  section: boolean;
}

/** What Follow asks the host to do. */
export type FollowCommand =
  | { kind: "navigate"; location: PresenceLocation }
  | { kind: "view"; view: PresenceView };

export interface FollowStep {
  follow: Follow;
  commands: FollowCommand[];
}

const unchanged = (follow: Follow): FollowStep => ({ follow, commands: [] });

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
function catchUp(
  follow: Following,
  leader: Person,
  reader: ReaderSide,
): FollowStep {
  const place = leader.location;
  if (!place) return unchanged(follow);
  const here = shownPlace(reader.place);
  if (!here || !samePlace(here, place)) {
    const last = follow.opening.at(-1);
    if (last && samePlace(last, place))
      return unchanged({ ...follow, waiting: true });
    return {
      follow: { ...follow, opening: [...follow.opening, place], waiting: true },
      commands: [{ kind: "navigate", location: place }],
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
  return reader.place === undefined && follow.opening.length === 0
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
 * The reader's page shows another place, or opens one while its live screens
 * start. The last place that Follow opened, or the person's own, means the
 * page caught up, and the reader then catches up with any move that the
 * person made meanwhile. An earlier place that Follow opened is still on its
 * way, and so is a place that the page opens. Any other place, and a page
 * with no screens, is the reader's own navigation, such as a press on another
 * screen or Back, and stops following. A page that resolved and `stays` at the
 * reader's place, such as after a failed read, is no navigation.
 */
export function readerMoved(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
  stays: boolean,
): FollowStep {
  const page = reader.place;
  if (follow.kind === "off" || page === undefined) return unchanged(follow);
  if (page.kind === "absent") return unchanged(notFollowing);
  const { place } = page;
  const theirs = leader?.location;
  const last = follow.opening.at(-1);
  if (
    page.kind === "pending" ||
    last === undefined ||
    !samePlace(place, last)
  ) {
    // A page shows the places that Follow opened in order, so the first
    // match and every place before it are behind the page. A place that the
    // page still opens stays on its way.
    const opened = follow.opening.findIndex((target) =>
      samePlace(target, place),
    );
    const ahead = page.kind === "pending" ? opened : opened + 1;
    if (opened >= 0)
      return unchanged({ ...follow, opening: follow.opening.slice(ahead) });
    const still = stays && last === undefined;
    if (!still && (!theirs || !samePlace(place, theirs)))
      return unchanged(notFollowing);
    if (page.kind === "pending") return unchanged(follow);
  }
  const arrived = { ...follow, opening: [] };
  return leader && !follow.paused
    ? catchUp(arrived, leader, reader)
    : unchanged(arrived);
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
export function queue(follow: Follow, location: PresenceLocation): Follow {
  return follow.kind === "on" ? { ...follow, queued: location } : follow;
}

/** A page attached: it opens the place that Follow keeps for it. */
export function attached(follow: Follow): FollowStep {
  if (follow.kind === "off" || follow.queued === undefined)
    return unchanged(follow);
  return {
    follow: { ...follow, queued: undefined },
    commands: [{ kind: "navigate", location: follow.queued }],
  };
}
