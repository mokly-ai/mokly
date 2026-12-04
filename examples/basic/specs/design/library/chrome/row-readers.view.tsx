import type { RowReadersProps } from "./row-readers.js";

/**
 * The people who have a catalogue row's entry open, in the order in which
 * they arrived: the first avatars, two unless `limit` says otherwise, each
 * the person's initials on a circle of their colour, overlapping by 3px, and
 * the count of the rest in muted ink. It stands at the row's end, before the
 * row's changed mark. The people in the bar name everyone and their place,
 * so assistive technology skips this depiction of them.
 */
export function RowReadersView({ limit = 2, readers }: RowReadersProps) {
  const rest = readers.length - limit;
  return (
    <span aria-hidden="true" className="cv-readers">
      {readers.slice(0, limit).map((reader) => (
        <span
          className="cv-readers-avatar"
          data-cv-person={reader.color}
          key={reader.name}
        >
          {reader.initials}
        </span>
      ))}
      {rest > 0 ? <span className="cv-readers-more">+{rest}</span> : null}
    </span>
  );
}
