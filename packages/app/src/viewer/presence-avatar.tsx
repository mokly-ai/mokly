import type { PersonColorIndex } from "@mokly/viewer";

import { personColors } from "../presence/colors";

import { readerInitials } from "./account-trigger";

/**
 * The sizes of a presence avatar: `bar` in the full bar's stack, `small` in
 * the follow chip, a row of the list of people and the compact control, and
 * `large` in a person's menu, and `thread` in a row of the Threads panel.
 */
export type AvatarSize = "bar" | "small" | "large" | "thread";

/** Another person, as an avatar draws them. */
export interface AvatarPerson {
  name: string;
  color: PersonColorIndex;
}

/**
 * A person's avatar: their initials, by the account avatar's rule, on a
 * circle of their colour. It is a picture, so assistive technology skips it;
 * whatever stands beside it names the person.
 */
export function PersonAvatar({
  person,
  size = "bar",
}: {
  person: AvatarPerson;
  size?: AvatarSize;
}) {
  return (
    <span
      className={"fo-canvas-avatar fo-presence-avatar fo-presence-" + size}
      data-person-color={personColors[person.color]}
      aria-hidden="true"
    >
      {readerInitials(person.name)}
    </span>
  );
}
