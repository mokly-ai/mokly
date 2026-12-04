/**
 * The people in the bar, in the order in which they arrived. The full bar
 * draws three avatars at most, each overlapping the one before it by 3
 * pixels, then the count of the rest. The compact bar draws one control:
 * the first avatar and the count of the rest. A person's control opens their
 * menu, the count opens the list of the people that the stack has no room
 * for, and the compact control opens the list of everyone, or, for one
 * person, their menu. A row of the list opens that person's menu in its
 * place. A menu opens as a popover under its control; on a compact bar, a
 * host that draws its menus in a bottom sheet hears of the menu in `onSheet`
 * instead. A press outside, Escape and a choice close the popover.
 *
 * The person whom the reader follows carries a ring in their colour. While
 * the host's live channel reconnects, the people wait: their controls are
 * disabled and fade after the retry glyph, which assistive technology reads
 * as the status Reconnecting.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import {
  AvatarMenu,
  PeopleMenu,
  type PresencePerson,
} from "../avatar-menu/avatar-menu.js";
import { CanvasIcon } from "../icons/canvas-icons.js";
import {
  PersonAvatar,
  personColorStyle,
} from "../person-avatar/person-avatar.js";

import { StackControl } from "./stack-control.js";

/** How many avatars the full bar draws before the count of the rest. */
const FULL_STACK = 3;

/** A menu of the people: one person's menu, or the list of some people. */
export type AvatarMenuTarget =
  { kind: "person"; id: string } | { kind: "people"; ids: readonly string[] };

/** The open popover: the control under which it stands, and its menu. */
interface OpenMenu {
  control: string;
  target: AvatarMenuTarget;
}

/**
 * The key of a person's control, apart from the keys of the count and the
 * compact control, whatever the person's id.
 */
function personControl(id: string): string {
  return `person:${id}`;
}

/** A person's name and place, the name of the control that stands for them. */
function personLabel(person: PresencePerson): string {
  return person.place === undefined
    ? person.name
    : `${person.name}, ${person.place}`;
}

/** While the people wait, the retry glyph and the status for assistive technology. */
function ReconnectStatus() {
  return (
    <span className="mbk-avatar-stack-status mbk-reset" title="Reconnecting">
      <CanvasIcon name="retry" size={14} />
      <span className="mbk-avatar-stack-status-text mbk-reset" role="status">
        Reconnecting
      </span>
    </span>
  );
}

export function AvatarStack({
  compact = false,
  following,
  onFollow,
  onGoTo,
  onSheet,
  people,
  reconnecting = false,
}: {
  /** Whether the stack draws the compact bar's one control. */
  compact?: boolean | undefined;
  /** The id of the person whom the reader follows. */
  following?: string | undefined;
  onFollow(id: string): void;
  onGoTo(id: string): void;
  /**
   * Opens a menu of the compact control in the host's own bottom sheet. Without
   * it, the compact control opens a popover too.
   */
  onSheet?: ((target: AvatarMenuTarget) => void) | undefined;
  /** The other people, in the order in which they arrived. */
  people: readonly PresencePerson[];
  /** Whether the host's live channel reconnects, so the people wait. */
  reconnecting?: boolean | undefined;
}) {
  const root = useRef<HTMLDivElement>(null);
  const controls = useRef(new Map<string, HTMLButtonElement>());
  const firstRow = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<OpenMenu>();
  const byId = new Map(people.map((person) => [person.id, person]));
  // A menu of a person who left, or of people who all left, closes.
  const shown =
    open === undefined || reconnecting
      ? undefined
      : open.target.kind === "person"
        ? byId.has(open.target.id)
          ? open
          : undefined
        : open.target.ids.some((id) => byId.has(id))
          ? open
          : undefined;
  // A menu that closed stays closed, also when its people come back.
  useEffect(() => {
    if (open && !shown) setOpen(undefined);
  }, [open, shown]);
  useLayoutEffect(() => {
    if (shown) firstRow.current?.focus();
  }, [shown]);
  useEffect(() => {
    const element = root.current;
    if (!shown || !element) return;
    const press = (event: PointerEvent) => {
      if (!(event.target instanceof Node) || !element.contains(event.target))
        setOpen(undefined);
    };
    const document = element.ownerDocument;
    document.addEventListener("pointerdown", press, true);
    return () => document.removeEventListener("pointerdown", press, true);
  }, [shown]);

  const close = () => {
    const control = shown?.control;
    setOpen(undefined);
    if (control !== undefined) controls.current.get(control)?.focus();
  };
  const choose = (pick: (id: string) => void, id: string) => {
    close();
    pick(id);
  };
  const toggle = (control: string, target: AvatarMenuTarget) => {
    if (shown?.control === control) setOpen(undefined);
    else if (compact && onSheet) onSheet(target);
    else setOpen({ control, target });
  };
  const menuOf = (control: string) => {
    if (shown?.control !== control) return undefined;
    const { target } = shown;
    if (target.kind === "people")
      return (
        <PeopleMenu
          firstRowRef={firstRow}
          onClose={close}
          onPerson={(id) =>
            setOpen({ control, target: { kind: "person", id } })
          }
          people={target.ids.flatMap((id) => byId.get(id) ?? [])}
        />
      );
    const person = byId.get(target.id);
    return person ? (
      <AvatarMenu
        firstRowRef={firstRow}
        onClose={close}
        onFollow={() => choose(onFollow, person.id)}
        onGoTo={() => choose(onGoTo, person.id)}
        person={person}
      />
    ) : undefined;
  };
  const control = (key: string) => (button: HTMLButtonElement | null) => {
    if (!button) return;
    controls.current.set(key, button);
    return () => {
      controls.current.delete(key);
    };
  };

  const everyone = people.map((person) => person.id);
  const [first] = people;
  const others = people.slice(FULL_STACK);
  return (
    <div
      className="mbk-avatar-stack mbk-reset"
      data-compact={compact ? "" : undefined}
      data-reconnecting={reconnecting ? "" : undefined}
      ref={root}
    >
      {reconnecting ? <ReconnectStatus /> : null}
      <span className="mbk-avatar-stack-people mbk-reset">
        {compact && first !== undefined ? (
          <StackControl
            disabled={reconnecting}
            expanded={shown?.control === "compact"}
            kind="compact"
            label={
              people.length === 1
                ? personLabel(first)
                : `${people.length} people here`
            }
            menu={menuOf("compact")}
            onPress={() =>
              toggle(
                "compact",
                people.length === 1
                  ? { kind: "person", id: first.id }
                  : { kind: "people", ids: everyone },
              )
            }
            ref={control("compact")}
            title={people.map((person) => person.name).join(", ")}
          >
            <PersonAvatar person={first} size="small" />
            {people.length > 1 ? (
              <span className="mbk-avatar-stack-count mbk-reset">
                +{people.length - 1}
              </span>
            ) : null}
          </StackControl>
        ) : null}
        {compact
          ? null
          : people.slice(0, FULL_STACK).map((person) => (
              <StackControl
                disabled={reconnecting}
                expanded={shown?.control === personControl(person.id)}
                followed={person.id === following}
                key={person.id}
                kind="person"
                label={personLabel(person)}
                menu={menuOf(personControl(person.id))}
                onPress={() =>
                  toggle(personControl(person.id), {
                    kind: "person",
                    id: person.id,
                  })
                }
                ref={control(personControl(person.id))}
                style={personColorStyle(person.color)}
                title={personLabel(person)}
              >
                <PersonAvatar person={person} />
              </StackControl>
            ))}
        {compact || others.length === 0 ? null : (
          <StackControl
            disabled={reconnecting}
            expanded={shown?.control === "others"}
            kind="others"
            label={`${others.length} more ${others.length === 1 ? "person" : "people"}`}
            menu={menuOf("others")}
            onPress={() =>
              toggle("others", {
                kind: "people",
                ids: others.map((person) => person.id),
              })
            }
            ref={control("others")}
            title={others.map((person) => person.name).join(", ")}
          >
            <span className="mbk-avatar-stack-more mbk-reset">
              +{others.length}
            </span>
          </StackControl>
        )}
      </span>
    </div>
  );
}
