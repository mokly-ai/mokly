/**
 * What every part of presence shares: another reader as a record, the
 * reader's colour, initials, and avatar. A host names a person's colour
 * by its index among the eight people colours of the palette, and each part
 * reads that colour's roles of the theme as `--mbk-person` and
 * `--mbk-on-person`.
 */

import type { CSSProperties } from "react";

import { PEOPLE_COLORS, type PersonColorIndex } from "../palette/palette.js";

export type { PersonColorIndex } from "../palette/palette.js";

/** Whether another reader is a person or an agent. */
export type PersonKind = "agent" | "person";

/** Another reader, as the parts of presence draw them. */
export interface Person {
  name: string;
  /** The index of the person's colour among the eight people colours. */
  color: PersonColorIndex;
  kind: PersonKind;
}

/**
 * The inline style that gives an element a person's colour: the fill as
 * `--mbk-person` and the ink on it as `--mbk-on-person`.
 */
export function personColorStyle(color: PersonColorIndex): CSSProperties {
  const name = PEOPLE_COLORS[color];
  const style: CSSProperties &
    Record<"--mbk-on-person" | "--mbk-person", string> = {
    "--mbk-on-person": `var(--cv-people-${name}-ink)`,
    "--mbk-person": `var(--cv-people-${name}-fill)`,
  };
  return style;
}

/**
 * A person's initials, as the product's account avatar draws them: the first
 * letter of each of the first two words of their name, so a name of one word
 * gives one letter. A name that is an address gives the initials of its
 * local part, so `jordan.lee@example.com` gives `JL`. A name without a
 * letter or a digit gives `?`.
 */
export function personInitials(name: string): string {
  const at = name.indexOf("@");
  const words = (at > 0 ? name.slice(0, at) : name)
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word.length > 0);
  const initials = words
    .slice(0, 2)
    .map((word) => (Array.from(word)[0] ?? "").toUpperCase())
    .join("");
  return initials || "?";
}

/**
 * The sizes of an avatar: `bar` in the bar's stack, `small` in a chip, a
 * menu row and the compact control, `large` for a menu's identity, and
 * `row` on a catalogue row.
 */
export type PersonAvatarSize = "bar" | "large" | "row" | "small";

/**
 * A person's avatar: their initials on a circle of their colour. It is a
 * picture, so assistive technology skips it; whatever stands beside it names
 * the person.
 */
export function PersonAvatar({
  person,
  size = "bar",
}: {
  person: Pick<Person, "color" | "name">;
  size?: PersonAvatarSize | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      className="mbk-person-avatar mbk-reset"
      data-size={size}
      style={personColorStyle(person.color)}
    >
      {personInitials(person.name)}
    </span>
  );
}
