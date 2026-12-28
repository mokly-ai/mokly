import type {
  CatalogueReader,
  RemoteCursor,
  RemoteSelection,
  ViewerPerson,
} from "@mokly/viewer";

import type { Participant, PresenceLocation, PresenceView } from "../api/types";

import { personColor } from "./colors";
import { frameRef, sameScreens } from "./place";
import type { Roster } from "./roster";

/**
 * Another person who has the project open, as their most recently active tab
 * shows them. The menu, Go to and Follow all read that tab.
 */
export interface Person extends ViewerPerson {
  /** The connection of their most recently active tab. */
  connection: string;
  /** Where that tab reads, or null while its page shows no screens. */
  location: PresenceLocation | null;
  /** That tab's zoom and the frame point under its stage's centre. */
  view: PresenceView | null;
}

/** What the canvas draws of the other people. */
export interface CanvasPresence {
  cursors: readonly RemoteCursor[];
  selections: readonly RemoteSelection[];
  readers: readonly CatalogueReader[];
}

export const emptyCanvas: CanvasPresence = {
  cursors: [],
  selections: [],
  readers: [],
};

/**
 * A person's most recently active tab: the one whose place, view or pointer
 * on the stage the client heard last, or, before it heard any, the last one
 * in the list.
 */
function activeTab(
  tabs: readonly Participant[],
  heard: ReadonlyMap<string, number>,
): Participant | undefined {
  let active = tabs.at(-1);
  let latest = 0;
  for (const tab of tabs) {
    const count = heard.get(tab.connection) ?? 0;
    if (count > latest) {
      latest = count;
      active = tab;
    }
  }
  return active;
}

/**
 * Each other user once, in the order in which the list first holds them. The
 * reader's own other tabs are left out: the reader sees nothing of them.
 */
export function peopleOf(roster: Roster, reader: string): Person[] {
  const tabs = new Map<string, Participant[]>();
  for (const participant of roster.participants.values()) {
    if (participant.user === reader) continue;
    const list = tabs.get(participant.user) ?? [];
    list.push(participant);
    tabs.set(participant.user, list);
  }
  return [...tabs].flatMap(([user, list]) => {
    const tab = activeTab(list, roster.heard);
    if (!tab) return [];
    return [
      {
        id: user,
        name: tab.name,
        kind: tab.kind,
        color: personColor(user),
        connection: tab.connection,
        location: tab.location,
        view: tab.view,
      },
    ];
  });
}

function viewerPerson({ id, name, kind, color }: Person): ViewerPerson {
  return { id, name, kind, color };
}

/**
 * The pointers and selections on the same screens as the reader, and the
 * people on the catalogue rows of their places on those screens.
 */
export function canvasOf(
  roster: Roster,
  people: readonly Person[],
  reader: PresenceLocation | null | undefined,
): CanvasPresence {
  if (!reader) return emptyCanvas;
  const shown = new Map(people.map((person) => [person.id, person]));
  const drawn = new Map(
    people.map((person) => [person.id, viewerPerson(person)]),
  );
  const cursors: RemoteCursor[] = [];
  const selections: RemoteSelection[] = [];
  for (const tab of roster.participants.values()) {
    const person = drawn.get(tab.user);
    if (!person) continue;
    const cursor = roster.cursors.get(tab.connection);
    if (cursor && sameScreens(cursor.frame, reader)) {
      const { x, y, dx, dy } = cursor;
      cursors.push({
        id: tab.connection,
        person,
        pointer: { frame: frameRef(cursor.frame), x, y, dx, dy },
      });
    }
    const selected = tab.selection;
    if (selected && sameScreens(selected.frame, reader)) {
      const frame = frameRef(selected.frame);
      selections.push({
        id: tab.connection,
        person,
        selection:
          selected.key === undefined ? { frame } : { frame, key: selected.key },
      });
    }
  }
  const readers = [...drawn].flatMap(([id, person]) => {
    const place = shown.get(id)?.location;
    return place && place.screenPath !== null && sameScreens(place, reader)
      ? [{ person, screenPath: place.screenPath }]
      : [];
  });
  return { cursors, selections, readers };
}
