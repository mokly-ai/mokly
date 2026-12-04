import type { CanvasPresence, Person } from "./people";
import { sameLocation } from "./place";

/** What the bar shows of the other people. */
export interface PresenceBar {
  /** The other people, in the order in which they arrived. */
  people: readonly Person[];
  /** Whether the live channel reconnects after its first retry failed. */
  reconnecting: boolean;
  /** The person whom the reader follows. */
  following: Person | undefined;
}

export const emptyBar: PresenceBar = {
  people: [],
  reconnecting: false,
  following: undefined,
};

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
  next: { reconnecting: boolean; following: string | undefined },
): PresenceBar {
  const same =
    previous.people.length === people.length &&
    previous.people.every((person, index) => sameShown(person, people[index]));
  const shown = same ? previous.people : people;
  const following =
    next.following === undefined
      ? undefined
      : shown.find(({ id }) => id === next.following);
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
