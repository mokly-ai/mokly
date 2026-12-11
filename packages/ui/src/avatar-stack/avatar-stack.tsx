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
 * instead. An open list follows the people of its control. A press outside,
 * Escape, Tab, a choice or the departure of its control closes the popover.
 *
 * The person whom the reader follows carries a ring in their colour. While
 * the host's live channel reconnects, the people wait: their controls are
 * disabled and fade after the retry glyph, which assistive technology reads
 * as the status Reconnecting.
 */

import type { PresencePerson } from "../avatar-menu/avatar-menu.js";
import { CanvasIcon } from "../icons/canvas-icons.js";
import {
  PersonAvatar,
  personColorStyle,
} from "../person-avatar/person-avatar.js";

import { StackControl } from "./stack-control.js";
import { useStackMenu } from "./stack-menu.js";

/** How many avatars the full bar draws before the count of the rest. */
const FULL_STACK = 3;

/** A menu of the people: one person's menu, or the list of some people. */
export type AvatarMenuTarget =
  { kind: "person"; id: string } | { kind: "people"; ids: readonly string[] };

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
  sheetOpen = false,
}: {
  /** Whether the stack draws the compact bar's one control. */
  compact?: boolean | undefined;
  /** The id of the person whom the reader follows. */
  following?: string | undefined;
  onFollow(id: string): void;
  onGoTo(id: string): void;
  /**
   * Opens a menu of the compact control in the host's own bottom sheet. Without
   * it, the compact control opens a popover. Pass `sheetOpen` when the sheet
   * opens and closes. A sheet list reads the latest `people`.
   */
  onSheet?: ((target: AvatarMenuTarget) => void) | undefined;
  /** The other people, in the order in which they arrived. */
  people: readonly PresencePerson[];
  /** Whether the host's live channel reconnects, so the people wait. */
  reconnecting?: boolean | undefined;
  /** Whether the host's compact people sheet is open. */
  sheetOpen?: boolean | undefined;
}) {
  const [first] = people;
  const avatars = people.slice(0, FULL_STACK);
  const others = people.slice(FULL_STACK);
  const menuPeople = new Map<string, readonly PresencePerson[]>();
  if (!reconnecting) {
    if (compact) {
      if (first && !onSheet) menuPeople.set("compact", people);
    } else {
      for (const person of avatars)
        menuPeople.set(personControl(person.id), [person]);
      if (others.length > 0) menuPeople.set("others", others);
    }
  }
  const lastAvatar = avatars.at(-1);
  const overflowFocus =
    compact && first
      ? "compact"
      : others.length === 0 && lastAvatar
        ? personControl(lastAvatar.id)
        : undefined;
  const { control, menuOf, overflowRef, popupOf, root, shown, toggle } =
    useStackMenu({
      menuPeople,
      onFollow,
      onGoTo,
      overflowFocus: reconnecting ? undefined : overflowFocus,
    });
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
            expanded={onSheet ? sheetOpen : shown === "compact"}
            hasPopup={popupOf("compact")}
            kind="compact"
            label={
              people.length === 1
                ? personLabel(first)
                : `${people.length} people here`
            }
            menu={menuOf("compact")}
            onPress={() => {
              if (!onSheet) toggle("compact");
              else
                onSheet(
                  people.length === 1
                    ? { kind: "person", id: first.id }
                    : { kind: "people", ids: people.map(({ id }) => id) },
                );
            }}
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
          : avatars.map((person) => (
              <StackControl
                disabled={reconnecting}
                expanded={shown === personControl(person.id)}
                followed={person.id === following}
                hasPopup={popupOf(personControl(person.id))}
                key={person.id}
                kind="person"
                label={personLabel(person)}
                menu={menuOf(personControl(person.id))}
                onPress={() => toggle(personControl(person.id))}
                ref={control(personControl(person.id))}
                style={personColorStyle(person.color)}
                title={personLabel(person)}
              >
                <PersonAvatar person={person} />
              </StackControl>
            ))}
        {compact || others.length === 0 ? null : (
          <StackControl
            containerRef={overflowRef}
            disabled={reconnecting}
            expanded={shown === "others"}
            hasPopup={popupOf("others")}
            kind="others"
            label={`${others.length} more ${others.length === 1 ? "person" : "people"}`}
            menu={menuOf("others")}
            onPress={() => toggle("others")}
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
