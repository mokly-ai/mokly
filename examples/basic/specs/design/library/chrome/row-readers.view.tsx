import { RowReaders } from "../../../../../../packages/ui/src/row-readers/row-readers.js";
import { personColorIndex } from "../schemas.js";

import type { RowReadersProps } from "./row-readers.js";

/**
 * The shipped readers of a catalogue row, in the order in which they
 * arrived: the first avatars, two unless `limit` says otherwise, each the
 * person's initials on a circle of their colour, overlapping by 3px, and
 * the count of the rest in muted ink. The shipped row draws them at its end,
 * before its changed mark. Assistive technology skips them.
 */
export function RowReadersView({ limit = 2, readers }: RowReadersProps) {
  return (
    <RowReaders
      limit={limit}
      readers={readers.map((reader) => ({
        color: personColorIndex(reader.color),
        id: reader.name,
        name: reader.name,
      }))}
    />
  );
}
