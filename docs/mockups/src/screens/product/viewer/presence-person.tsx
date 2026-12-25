import type { PresencePerson } from "../../../fixtures/presence";
import { publication } from "../../../fixtures/publications";

import { compactLabel } from "./published-bar";

/** The presence that a drawing's bar shows. */
export interface BarPresence {
  /** The others who have the project open, in the order they arrived. */
  people: readonly PresencePerson[];
  /**
   * The reference that the reader reads, by the compact bar's name, when it
   * is not the branch of the drawings, such as the pull request that
   * following moved them to.
   */
  reader?: string;
  /** The person whom the reader follows. */
  following?: PresencePerson;
  /** Whether the live channel reconnects, so the people wait. */
  reconnecting?: boolean;
  /**
   * The menu that the drawing opens over the bar: a person's, or the list of
   * people. The control under which it stands is drawn open.
   */
  menu?: PresencePerson | "people";
}

/** The branch of the drawings, by the compact bar's name. */
const branch = compactLabel(publication.branch);

/**
 * Where a person is, as the reader sees it: the screen, and the person's
 * reference after it when it is not the reader's, such as `Home · #1`.
 */
export function placeOf(
  person: PresencePerson,
  reader: string | undefined,
): string {
  const theirs = person.reference ?? branch;
  return theirs === (reader ?? branch)
    ? person.screen
    : person.screen + " · " + theirs;
}

/** A person's name and place, the name of the control that stands for them. */
export function personName(
  person: PresencePerson,
  reader: string | undefined,
): string {
  return person.name + ", " + placeOf(person, reader);
}

/**
 * A person's avatar: a circle in their colour with their initials, on a ring
 * of the bar's surface, so that the stack's avatars stay apart. It is a
 * picture, so assistive technology skips it; whatever it stands beside names
 * the person. `small` is the size inside a chip, a menu row and the compact
 * control, `large` the size of a menu's identity, and `thread` the size of a
 * row of the Threads panel.
 */
export function PersonAvatar({
  person,
  size = "bar",
}: {
  person: Pick<PresencePerson, "color" | "initials">;
  size?: "bar" | "small" | "large" | "thread";
}) {
  return (
    <span
      className={"fo-canvas-avatar fo-presence-avatar fo-presence-" + size}
      data-person-color={person.color}
      aria-hidden="true"
    >
      {person.initials}
    </span>
  );
}
