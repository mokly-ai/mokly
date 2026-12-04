import type { PresenceLocation, PresenceView } from "../api/types";

import type { Person } from "./people";
import { samePlace } from "./place";

/** Whom the reader follows, and how far the reader's view has caught up. */
export type Follow =
  | { kind: "off" }
  | {
      kind: "on";
      /** The user ID of the person whom the reader follows. */
      leader: string;
      /** Whether the reader's socket reconnects, so nothing moves. */
      paused: boolean;
      /** The places that Follow opened and the reader's page has not shown. */
      opening: readonly PresenceLocation[];
      /** Whether the person's view waits for the reader's stage to show it. */
      waiting: boolean;
    };

type Following = Extract<Follow, { kind: "on" }>;

export const notFollowing: Follow = { kind: "off" };

/** The reader's side: their place, and whether their stage shows a section. */
export interface ReaderSide {
  /** Null while the page shows no publication; undefined while it resolves. */
  place: PresenceLocation | null | undefined;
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
  return location && view?.frame.publication === location.publication
    ? view
    : undefined;
}

/**
 * Keep the reader in step with the person: open the person's place when the
 * reader is elsewhere and Follow has not opened it yet, then set the person's
 * view once the reader's stage shows a section of it. A person whose page
 * shows no publication moves nothing until it shows one.
 */
function catchUp(
  follow: Following,
  leader: Person,
  reader: ReaderSide,
): FollowStep {
  const place = leader.location;
  if (!place) return unchanged(follow);
  if (!reader.place || !samePlace(reader.place, place)) {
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

/** Follow a person: go to their place, then keep in step with them. */
export function startFollow(leader: Person, reader: ReaderSide): FollowStep {
  return catchUp(
    {
      kind: "on",
      leader: leader.id,
      paused: false,
      opening: [],
      waiting: false,
    },
    leader,
    reader,
  );
}

/**
 * The person's tabs changed. Following stops when the last tab of the person
 * leaves or expires. Otherwise the reader goes to the person's new place, or
 * takes their new view. Nothing moves while the reader's socket reconnects.
 */
export function leaderMoved(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
): FollowStep {
  if (follow.kind === "off" || follow.paused) return unchanged(follow);
  if (!leader) return unchanged(notFollowing);
  return catchUp(follow, leader, reader);
}

/**
 * The reader's page shows another place. A place that Follow opened, or the
 * person's own, keeps following; any other is the reader's own navigation,
 * such as a press on another screen or Back, and stops it. Once the page
 * shows the last place that Follow opened, the reader catches up with any
 * move that the person made meanwhile.
 */
export function readerMoved(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
): FollowStep {
  const place = reader.place;
  if (follow.kind === "off" || place === undefined) return unchanged(follow);
  if (place === null) return unchanged(notFollowing);
  const opened = follow.opening.findIndex((target) => samePlace(target, place));
  const theirs = leader?.location;
  if (opened < 0 && !(theirs && samePlace(place, theirs)))
    return unchanged(notFollowing);
  if (opened >= 0 && opened < follow.opening.length - 1)
    return unchanged(follow);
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
  return catchUp(follow, leader, reader);
}

/** The reader's socket closed: following pauses until it opens again. */
export function socketDown(follow: Follow): Follow {
  return follow.kind === "on" ? { ...follow, paused: true } : follow;
}

/**
 * The first list after the reader's socket opened again. Following resumes
 * at once when the list holds the person, and it stops when it does not.
 */
export function socketBack(
  follow: Follow,
  leader: Person | undefined,
  reader: ReaderSide,
): FollowStep {
  if (follow.kind === "off" || !follow.paused) return unchanged(follow);
  if (!leader) return unchanged(notFollowing);
  return catchUp({ ...follow, paused: false }, leader, reader);
}
