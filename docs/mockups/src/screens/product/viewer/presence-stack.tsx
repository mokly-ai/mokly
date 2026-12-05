import type { PresencePerson } from "../../../fixtures/presence";
import { Icon } from "../icons";
import { Action } from "../page-parts";

import { CompactFollow } from "./presence-follow";
import { PersonAvatar, personName } from "./presence-person";
import type { BarPresence } from "./presence-person";
import type { SlotBar } from "./published-bar";

/**
 * The people in the bar's end slot, before History on the full bar and
 * before More on the compact bar. Each control is the registered Button
 * through `Action`, which a published slot leads nowhere, as the bar's other
 * controls do. A person's avatar opens their menu with Go to and Follow, the
 * overflow opens the list of the people that the stack has no room for, and
 * the compact control opens the list of everyone, or, for one other person,
 * that person's menu. Each control says that it opens a menu, and a drawing
 * of an open menu draws its control open, as the live controls do. Their
 * look is `viewer-canvas-presence.css`, which `viewer.css` imports, so the
 * application draws the people from the same rules.
 */

/** How many avatars the full bar draws before its overflow control. */
export const fullStack = 3;

/**
 * How many avatars the compact control draws: one, so that a phone's pill
 * keeps the room for its reference's name.
 */
const compactStack = 1;

/** A control of the people, by the names that the live controls use. */
export type PresenceControl = `person:${string}` | "others" | "compact";

/**
 * The control under which one composition draws the open menu. A person's
 * menu stands under their avatar where the full bar's stack draws them. A
 * row of the list opens a person's menu in the list's place, so the menu of
 * a person in the overflow stands under the overflow, and on the compact bar
 * every menu stands under its one control.
 */
export function openControl(
  bar: SlotBar,
  presence: BarPresence,
): PresenceControl | undefined {
  const { menu } = presence;
  if (menu === undefined) return undefined;
  if (bar.compact) return "compact";
  const stacked =
    menu !== "people" &&
    presence.people.slice(0, fullStack).some(({ key }) => key === menu.key);
  return stacked ? `person:${menu.key}` : "others";
}

/**
 * The class of a control's wrapper: `fo-presence-open` marks the control
 * whose menu the drawing opens, which is the menu's anchor.
 */
function wrapperClass(base: string, open: boolean): string {
  return base + (open ? " fo-presence-open" : "");
}

/**
 * One person in the full bar's stack: their avatar laid over the registered
 * Button that is the control, as the account's avatar is. The Button keeps
 * the person's name and place as its name, and the avatar stays out of the
 * accessibility tree. The person whom the reader follows carries a ring in
 * their colour. While the live channel reconnects, the control waits
 * disabled and its avatar fades with it.
 */
function PersonTrigger({
  person,
  reader,
  followed,
  open,
  waiting,
}: {
  person: PresencePerson;
  reader: string | undefined;
  followed: boolean;
  open: boolean;
  waiting: boolean;
}) {
  const name = personName(person, reader);
  return (
    <span
      className={wrapperClass(
        "fo-presence-person" + (followed ? " fo-presence-followed" : ""),
        open,
      )}
      data-person-color={person.color}
      title={name}
    >
      <Action
        instance={"viewer-presence-" + person.key}
        label={person.name}
        whole={name}
        tone="quiet"
        size="sm"
        block
        singleLine
        hasPopup="menu"
        expanded={open}
        disabled={waiting}
      />
      <PersonAvatar person={person} />
    </span>
  );
}

/**
 * The full bar's overflow: the count of the people its stack has no room
 * for, which opens the list of them. Its tooltip names them.
 */
function OthersTrigger({
  others,
  open,
  waiting,
}: {
  others: readonly PresencePerson[];
  open: boolean;
  waiting: boolean;
}) {
  const count = "+" + String(others.length);
  return (
    <span
      className={wrapperClass("fo-presence-person", open)}
      title={others.map(({ name }) => name).join(", ")}
    >
      <Action
        instance="viewer-presence-others"
        label={count}
        whole={String(others.length) + " more people"}
        tone="quiet"
        size="sm"
        block
        singleLine
        hasPopup="menu"
        expanded={open}
        disabled={waiting}
      />
      <span
        className="fo-canvas-avatar fo-presence-avatar fo-presence-bar fo-presence-count"
        aria-hidden="true"
      >
        {count}
      </span>
    </span>
  );
}

/**
 * The compact bar's one control for the people: the first avatar and the
 * count of the rest, which opens the list of people, or, for one person,
 * their menu. Its wrapper carries the mark of the open control.
 */
function CompactTrigger({
  presence,
  open,
  waiting,
}: {
  presence: BarPresence;
  open: boolean;
  waiting: boolean;
}) {
  const { people } = presence;
  const [only] = people;
  const rest = people.length - compactStack;
  const name =
    people.length === 1 && only !== undefined
      ? personName(only, presence.reader)
      : String(people.length) + " people here";
  return (
    <span className={wrapperClass("fo-presence-compact", open)}>
      <Action
        instance="viewer-presence-compact"
        label={name}
        tone="quiet"
        size="sm"
        singleLine
        hasPopup="menu"
        expanded={open}
        disabled={waiting}
        content={
          <span className="fo-presence-face">
            {people.slice(0, compactStack).map((person) => (
              <PersonAvatar key={person.key} person={person} size="small" />
            ))}
            {rest > 0 && (
              <span className="fo-presence-face-count">
                {"+" + String(rest)}
              </span>
            )}
          </span>
        }
      />
    </span>
  );
}

/**
 * While the live channel reconnects: the retry glyph before the waiting
 * people, titled Reconnecting, and the same word as a status for assistive
 * technology. A reconnect is brief, so the bar spends no room on the word.
 */
function ReconnectStatus() {
  return (
    <span className="fo-presence-status" title="Reconnecting">
      <Icon name="retry" size={14} />
      <span className="fo-sr-only" role="status">
        Reconnecting
      </span>
    </span>
  );
}

/**
 * The people of one bar composition: the stack and its overflow on the full
 * bar, and one control on the compact bar, or the control that stops
 * following in its place. The full bar draws whom the reader follows beside
 * the publication pill, in `presence-follow.tsx`.
 */
export function PresenceSlot({
  bar,
  presence,
}: {
  bar: SlotBar;
  presence: BarPresence;
}) {
  const waiting = presence.reconnecting === true;
  const root = "fo-presence" + (waiting ? " fo-presence-waiting" : "");
  const open = openControl(bar, presence);
  if (bar.compact)
    return (
      <span className={root}>
        {waiting && <ReconnectStatus />}
        {presence.following === undefined ? (
          <CompactTrigger
            presence={presence}
            open={open === "compact"}
            waiting={waiting}
          />
        ) : (
          <CompactFollow person={presence.following} />
        )}
      </span>
    );
  const shown = presence.people.slice(0, fullStack);
  const others = presence.people.slice(fullStack);
  return (
    <span className={root}>
      {waiting && <ReconnectStatus />}
      <span className="fo-presence-stack">
        {shown.map((person) => (
          <PersonTrigger
            key={person.key}
            person={person}
            reader={presence.reader}
            followed={person.key === presence.following?.key}
            open={open === `person:${person.key}`}
            waiting={waiting}
          />
        ))}
        {others.length > 0 && (
          <OthersTrigger
            others={others}
            open={open === "others"}
            waiting={waiting}
          />
        )}
      </span>
    </span>
  );
}
