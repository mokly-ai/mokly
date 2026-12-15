/**
 * The readers of a catalogue row: the people who have the row's entry open,
 * in the order that the host gives. The first avatars, two unless `limit`
 * says otherwise, overlap by 3 pixels, and the count of the rest follows in
 * muted ink. The row draws its readers at its end, before its changed mark.
 * The host names everyone and their place, so assistive technology skips
 * this depiction of them.
 */

import { PersonAvatar, type Person } from "../person-avatar/person-avatar.js";

/** One reader of a row's entry. */
export interface RowReader extends Pick<Person, "color" | "name"> {
  /** Names the person, unique among the row's readers. */
  id: string;
}

export function RowReaders({
  limit = 2,
  readers,
}: {
  /** How many avatars the readers draw before the count of the rest. */
  limit?: number | undefined;
  readers: readonly RowReader[];
}) {
  const rest = readers.length - limit;
  return (
    <span aria-hidden="true" className="mbk-row-readers mbk-reset">
      {readers.slice(0, limit).map((reader) => (
        <PersonAvatar key={reader.id} person={reader} size="row" />
      ))}
      {rest > 0 ? (
        <span className="mbk-row-readers-more mbk-reset">+{rest}</span>
      ) : null}
    </span>
  );
}
