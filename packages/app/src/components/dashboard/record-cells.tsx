import { Avatar } from "@firna/ui/avatar";
import type { ReactNode } from "react";

import { StatusBadge } from "../controls";
import type { StatusTone } from "../controls";

/**
 * The parts of a record row and a record header, as the catalogue's
 * `dashboard/record-cells.tsx` draws them: the record's mark, its first
 * cell, a relative day and the badges whose words carry a state.
 */

/**
 * The initials a name or an address draws in its mark. An address draws
 * them from its part before the `@`: "jordan.mccallister" gives "JM", and
 * "riley" gives "RI".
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
  return picked.toUpperCase() || "?";
}

/**
 * A record's picture: a round initials avatar for a person and a rounded
 * square with the first letter for a workspace. It is decorative, because
 * the name beside it is the record's name.
 */
export function RecordMark({
  kind,
  text,
  size,
}: {
  kind: "person" | "workspace";
  text: string;
  size: number;
}) {
  return (
    <Avatar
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

/**
 * A plan as a badge: Team in the success tone and Free in the neutral one.
 * The word carries the plan; the tone only repeats it.
 */
export function PlanBadge({ plan }: { plan: string }) {
  return (
    <StatusBadge label={plan} tone={plan === "Team" ? "success" : "neutral"} />
  );
}

/**
 * A result or a state as a badge with a dot. The word carries it, so the
 * tone never says it alone.
 */
export function StateBadge({
  label,
  tone,
}: {
  label: string;
  tone: StatusTone;
}) {
  return <StatusBadge label={label} tone={tone} dot />;
}
