import { useEffect, useMemo, useState } from "react";

import type {
  BarPerson,
  MenuChoice,
  MenuTarget,
  OpenMenu,
} from "./presence-menu";

/** How many avatars the full bar draws before the count of the rest. */
const fullStack = 3;

/** The people whom the full bar draws as avatars, each its own control. */
export function stackAvatars(people: readonly BarPerson[]): BarPerson[] {
  return people.slice(0, fullStack);
}

/** The people behind the full bar's count, whose control lists them. */
export function stackOthers(people: readonly BarPerson[]): BarPerson[] {
  return people.slice(fullStack);
}

/** The key of a person's own control on the full bar. */
export function personControl(id: string): string {
  return "person:" + id;
}

/** The ids of some people, in the bar's order. */
function idsOf(people: readonly BarPerson[]): string[] {
  return people.map(({ id }) => id);
}

/**
 * The menu that each control of the people opens now, by the control's key.
 * The full bar draws a control for each avatar's person and one for the list
 * behind the count. The compact bar draws one control, for one person's menu
 * or the list of everyone, unless the control that stops following stands in
 * its place.
 */
function peopleControls(
  people: readonly BarPerson[],
  bar: { compact: boolean; following: boolean },
): ReadonlyMap<string, MenuTarget> {
  const controls = new Map<string, MenuTarget>();
  const [first] = people;
  if (bar.compact) {
    if (first && !bar.following)
      controls.set(
        "compact",
        people.length === 1
          ? { kind: "person", id: first.id }
          : { kind: "people", ids: idsOf(people) },
      );
    return controls;
  }
  for (const person of stackAvatars(people))
    controls.set(personControl(person.id), { kind: "person", id: person.id });
  const others = stackOthers(people);
  if (others.length > 0)
    controls.set("others", { kind: "people", ids: idsOf(others) });
  return controls;
}

/**
 * What the reader's choice shows now: the menu of its control, or the menu of
 * the person whom a row chose while that control still names them. Nothing
 * once the bar draws no such control.
 */
function shownMenu(
  choice: MenuChoice | undefined,
  controls: ReadonlyMap<string, MenuTarget>,
): OpenMenu | undefined {
  if (choice === undefined) return undefined;
  const target = controls.get(choice.control);
  if (target === undefined) return undefined;
  const { control, person } = choice;
  if (person === undefined) return { control, target };
  const named =
    target.kind === "people"
      ? target.ids.includes(person)
      : target.id === person;
  return named
    ? { control, target: { kind: "person", id: person } }
    : undefined;
}

/**
 * The menu of the people that the reader opened, as the bar draws it now. A
 * menu whose control goes closes, and so does each menu while the bar is
 * `closed` and when the bar changes composition; it stays closed after.
 */
export function usePresenceMenu(
  people: readonly BarPerson[],
  bar: { compact: boolean; following: boolean; closed: boolean },
): {
  shown: OpenMenu | undefined;
  choose: (choice: MenuChoice | undefined) => void;
} {
  const { compact, following, closed } = bar;
  const [choice, choose] = useState<MenuChoice>();
  const shown = useMemo(
    () =>
      closed
        ? undefined
        : shownMenu(choice, peopleControls(people, { compact, following })),
    [choice, people, compact, following, closed],
  );
  useEffect(() => {
    if (choice && !shown) choose(undefined);
  }, [choice, shown]);
  useEffect(() => choose(undefined), [compact]);
  return { shown, choose };
}
