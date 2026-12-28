import type { PersonColorIndex } from "@mokly/viewer";

import type { PresenceLocation } from "../api/types";

import { canvasOf, emptyCanvas } from "./people";
import type { CanvasPresence, Person } from "./people";
import { sameLocation } from "./place";
import { emptyRoster } from "./roster";
import type { Roster } from "./roster";

/** The person whom the reader follows, as the bar draws them. */
export interface FollowedPerson {
  id: string;
  name: string;
  color: PersonColorIndex;
}

/** What the bar shows of the other people. */
export interface PresenceBar {
  /** The other people, in the order in which they arrived. */
  people: readonly Person[];
  /** Whether the live channel reconnects after its first retry failed. */
  reconnecting: boolean;
  /**
   * The person whom the reader follows, for as long as Follow lasts, also
   * while the reader's list holds no tab of theirs.
   */
  following: FollowedPerson | undefined;
}

export const emptyBar: PresenceBar = {
  people: [],
  reconnecting: false,
  following: undefined,
};

function sameFollowed(
  left: FollowedPerson | undefined,
  right: FollowedPerson | undefined,
): boolean {
  if (left === undefined || right === undefined) return left === right;
  return (
    left.id === right.id &&
    left.name === right.name &&
    left.color === right.color
  );
}

/** Whether the bar draws a person the same: it draws no view. */
function sameShown(left: Person, right: Person | undefined): boolean {
  return (
    right !== undefined &&
    left.id === right.id &&
    left.name === right.name &&
    left.kind === right.kind &&
    left.color === right.color &&
    left.connection === right.connection &&
    sameLocation(left.location, right.location)
  );
}

/**
 * The bar's next snapshot: the previous one while it draws the same, so a
 * view that another reader moves does not draw the bar again.
 */
export function barSnapshot(
  previous: PresenceBar,
  people: readonly Person[],
  next: { reconnecting: boolean; following: FollowedPerson | undefined },
): PresenceBar {
  const same =
    previous.people.length === people.length &&
    previous.people.every((person, index) => sameShown(person, people[index]));
  const shown = same ? previous.people : people;
  const following = sameFollowed(previous.following, next.following)
    ? previous.following
    : next.following;
  if (
    shown === previous.people &&
    following === previous.following &&
    next.reconnecting === previous.reconnecting
  )
    return previous;
  return { people: shown, reconnecting: next.reconnecting, following };
}

function sameValue(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * The canvas's next snapshot. Each list keeps its identity while it holds the
 * same, so a pointer that moves draws the pointers again and not the
 * selections or the catalogue's readers.
 */
export function canvasSnapshot(
  previous: CanvasPresence,
  next: CanvasPresence,
): CanvasPresence {
  const cursors = sameValue(previous.cursors, next.cursors)
    ? previous.cursors
    : next.cursors;
  const selections = sameValue(previous.selections, next.selections)
    ? previous.selections
    : next.selections;
  const readers = sameValue(previous.readers, next.readers)
    ? previous.readers
    : next.readers;
  if (
    cursors === previous.cursors &&
    selections === previous.selections &&
    readers === previous.readers
  )
    return previous;
  return { cursors, selections, readers };
}

/**
 * What React reads of the people: the bar's and the canvas's snapshots, and
 * the listeners that hear when one of them changes.
 */
export class PresenceSnapshots {
  private barShown: PresenceBar = emptyBar;
  private canvasShown: CanvasPresence = emptyCanvas;
  private readonly listeners = new Set<() => void>();

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly bar = () => this.barShown;

  readonly canvas = () => this.canvasShown;

  /**
   * Draw the people again. While the channel reconnects, the canvas draws no
   * pointer and no selection, and the catalogue keeps the people's last
   * places.
   */
  update(
    roster: Roster,
    people: readonly Person[],
    next: {
      reconnecting: boolean;
      following: FollowedPerson | undefined;
      location: PresenceLocation | null | undefined;
    },
  ) {
    const bar = barSnapshot(this.barShown, people, next);
    const drawn = next.reconnecting ? emptyRoster : roster;
    const canvas = canvasSnapshot(
      this.canvasShown,
      canvasOf(drawn, bar.people, next.location),
    );
    if (bar === this.barShown && canvas === this.canvasShown) return;
    this.barShown = bar;
    this.canvasShown = canvas;
    for (const listener of this.listeners) listener();
  }
}

/**
 * Whether the person whom the reader follows moved: another tab became their
 * most recent, their place changed, their view changed, or they left.
 */
export function leaderChanged(
  before: Person | undefined,
  after: Person | undefined,
): boolean {
  if (!before || !after) return before !== after;
  return (
    before.connection !== after.connection ||
    !sameLocation(before.location, after.location) ||
    before.view !== after.view
  );
}
