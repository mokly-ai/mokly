import type { CursorProps } from "../../../library/canvas/cursor.js";
import type { RowReadersProps } from "../../../library/chrome/row-readers.js";

/**
 * One person who has the catalogue open in a host that shows presence, such
 * as Mokly Cloud: the name on their pointer, from which their avatar takes
 * its initials, and their colour, one of the eight people colours of the
 * Canvas palette, which the host derives from their user ID.
 */
export interface CanvasPerson {
  /** The person's key in the instance keys of their marks. */
  key: string;
  name: string;
  color: CursorProps["color"];
}

/**
 * The people of the Presence artboards, the members whom the cloud's
 * presence drawings show, each in the colour that the cloud's drawings give
 * them. A colour comes from the user ID, so two people can share one, but
 * among eight colours these six do not.
 */
export const PEOPLE = {
  maya: { key: "maya", name: "Maya Chen", color: "blue" },
  sam: { key: "sam", name: "Sam", color: "orange" },
  tomas: { key: "tomas", name: "Tomás Ruiz", color: "cyan" },
  priya: { key: "priya", name: "Priya Shah", color: "fuchsia" },
  noor: { key: "noor", name: "Noor Haddad", color: "red" },
  jordan: { key: "jordan", name: "Jordan Lee", color: "yellow" },
} as const satisfies Record<string, CanvasPerson>;

/** The readers of a catalogue row: each person's name and colour. */
export function readersOf(
  people: readonly CanvasPerson[],
): RowReadersProps["readers"] {
  return people.map(({ color, name }) => ({ color, name }));
}
