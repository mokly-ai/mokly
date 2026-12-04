import type {
  Participant,
  PresenceCursor,
  PresenceMessage,
} from "../api/types";

/**
 * The other sockets of the project, as this client last heard of them. The
 * server keeps no pointer, so the roster keeps each one it hears until the
 * next list.
 */
export interface Roster {
  /** Each participant by connection, in the order of the list. */
  readonly participants: ReadonlyMap<string, Participant>;
  /** The last pointer of each connection whose pointer is on its stage. */
  readonly cursors: ReadonlyMap<string, PresenceCursor>;
  /**
   * When the client last heard each connection's place, view or pointer on
   * the stage, as a count of such events, so a person's most recently active
   * tab is the connection with the highest count.
   */
  readonly heard: ReadonlyMap<string, number>;
  /** How many such events the client has heard. */
  readonly events: number;
}

export const emptyRoster: Roster = {
  participants: new Map(),
  cursors: new Map(),
  heard: new Map(),
  events: 0,
};

function without<T>(map: ReadonlyMap<string, T>, key: string): Map<string, T> {
  const next = new Map(map);
  next.delete(key);
  return next;
}

/** The roster with one more event heard from the connection. */
function heardFrom(roster: Roster, connection: string): Roster {
  const events = roster.events + 1;
  return {
    ...roster,
    heard: new Map(roster.heard).set(connection, events),
    events,
  };
}

/** A new list: its participants, no pointer, and the activity of its tabs. */
function replaced(roster: Roster, list: readonly Participant[]): Roster {
  const participants = new Map(list.map((entry) => [entry.connection, entry]));
  const heard = new Map(
    [...roster.heard].filter(([connection]) => participants.has(connection)),
  );
  return { participants, cursors: new Map(), heard, events: roster.events };
}

/**
 * Apply one presence message. A list replaces the roster, a join adds its
 * participant or replaces the entry of its connection in place, and a leave
 * removes one. An event replaces the value of its kind for its connection,
 * and an event or a leave of a connection that the roster does not hold
 * changes nothing. A place, a view or a pointer on the stage also marks its
 * connection as the one heard from last. A pointer that leaves the stage does
 * not, because a tab that hides sends one.
 */
export function applyPresence(
  roster: Roster,
  message: PresenceMessage,
): Roster {
  if (message.type === "presence")
    return replaced(roster, message.participants);
  if (message.type === "join") {
    const { participant } = message;
    return {
      ...roster,
      participants: new Map(roster.participants).set(
        participant.connection,
        participant,
      ),
    };
  }
  const known = roster.participants.get(message.connection);
  if (!known) return roster;
  if (message.type === "leave")
    return {
      participants: without(roster.participants, message.connection),
      cursors: without(roster.cursors, message.connection),
      heard: without(roster.heard, message.connection),
      events: roster.events,
    };
  if (message.type === "cursor") {
    if (message.cursor === null)
      return {
        ...roster,
        cursors: without(roster.cursors, message.connection),
      };
    const cursors = new Map(roster.cursors).set(
      message.connection,
      message.cursor,
    );
    return heardFrom({ ...roster, cursors }, message.connection);
  }
  const participants = new Map(roster.participants);
  if (message.type === "selection") {
    participants.set(known.connection, {
      ...known,
      selection: message.selection,
    });
    return { ...roster, participants };
  }
  participants.set(
    known.connection,
    message.type === "location"
      ? { ...known, location: message.location }
      : { ...known, view: message.view },
  );
  return heardFrom({ ...roster, participants }, known.connection);
}
