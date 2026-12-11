import type { ReactNode } from "react";

import { Avatar } from "../../../entries/design/avatar.mockup";

/**
 * The initials a name or an address draws in its avatar or mark. An address
 * draws them from its part before the `@`: "jordan.mccallister" gives "JM",
 * and "riley" gives "RI".
 */
export function initialsOf(text: string, letters: 1 | 2): string {
  const words = (text.split("@")[0] ?? text)
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 0);
  const first = words[0] ?? text;
  const picked =
    letters === 1 || words.length < 2
      ? first.slice(0, letters)
      : first.slice(0, 1) + (words[1] ?? "").slice(0, 1);
  return picked.toUpperCase();
}

/**
 * A record's picture: a round initials avatar for a person and a rounded
 * square with the first letter for a workspace. It is decorative, because the
 * name beside it is the record's name.
 */
export function RecordMark({
  kind,
  text,
  size,
  instance,
}: {
  kind: "person" | "workspace";
  text: string;
  size: number;
  instance: string;
}) {
  return (
    <Avatar
      moklyInstance={instance}
      label={initialsOf(text, kind === "person" ? 2 : 1)}
      tone="soft"
      shape={kind === "person" ? "circle" : "square"}
      size={size}
      decorative
    />
  );
}

/**
 * A table's first cell for a record: its mark, its name in semibold and a
 * muted line beneath it, which `mono` sets in Geist Mono for an address or a
 * login.
 */
export function RecordCell({
  mark,
  title,
  detail,
  mono = false,
}: {
  mark: ReactNode;
  title: string;
  detail?: string;
  mono?: boolean;
}) {
  return (
    <span className="fo-record">
      {mark}
      <span className="fo-record-copy">
        <span className="fo-record-title">{title}</span>
        {detail === undefined ? null : (
          <span
            className={
              "fo-record-detail" + (mono ? " fo-record-detail-mono" : "")
            }
          >
            {detail}
          </span>
        )}
      </span>
    </span>
  );
}

/** A day that a relative time names, with the exact date as its tooltip. */
export function RelativeDay({ text, date }: { text: string; date?: string }) {
  return date === undefined ? (
    <span className="fo-muted">{text}</span>
  ) : (
    <span title={date}>{text}</span>
  );
}
