import type { CursorProps } from "../../../library/canvas/cursor.js";
import type { RowReadersProps } from "../../../library/chrome/row-readers.js";

/**
 * One person who has the catalogue open in a host that shows presence, such
 * as Mokly Cloud: the name on their pointer, the initials of their avatar,
 * and their colour, one of the four people colours of the Canvas palette,
 * which the host derives from their user ID.
 */
export interface CanvasPerson {
  /** The person's key in the instance keys of their marks. */
  key: string;
  name: string;
  initials: string;
  color: CursorProps["color"];
}

/**
 * The people of the Presence artboards, the members whom the cloud's
 * presence drawings show. Two of them share a colour with another, because a
 * colour comes from the user ID.
 */
export const PEOPLE = {
  maya: { key: "maya", name: "Maya Chen", initials: "MC", color: "blue" },
  sam: { key: "sam", name: "Sam", initials: "SA", color: "orange" },
  tomas: { key: "tomas", name: "Tomás Ruiz", initials: "TR", color: "violet" },
  priya: { key: "priya", name: "Priya Shah", initials: "PS", color: "pink" },
  noor: { key: "noor", name: "Noor Haddad", initials: "NH", color: "orange" },
  jordan: { key: "jordan", name: "Jordan Lee", initials: "JL", color: "blue" },
} as const satisfies Record<string, CanvasPerson>;

/** The readers of a catalogue row: each person's name, initials and colour. */
export function readersOf(
  people: readonly CanvasPerson[],
): RowReadersProps["readers"] {
  return people.map(({ color, initials, name }) => ({ color, initials, name }));
}
