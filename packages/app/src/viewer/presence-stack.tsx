import { useLayoutEffect, useRef } from "react";
import type { View } from "react-native";

import { Action } from "../components/action";
import { personColors } from "../presence/colors";

import { useCompactBar } from "./bar-width";
import { PersonAvatar } from "./presence-avatar";
import { MenuControl, ReconnectStatus } from "./presence-control";
import type { PresenceSlotInput } from "./presence-control";
import { personControl, stackAvatars, stackOthers } from "./presence-controls";
import { CompactFollow } from "./presence-follow";
import { personLabel } from "./presence-menu";
import type { BarPerson } from "./presence-menu";

/**
 * What a person's control opens: a menu of Go to and Follow, or, for a
 * person whose page shows no publication, a popover of who they are alone.
 */
function personPopup(person: BarPerson): "menu" | "dialog" {
  return person.place === undefined ? "dialog" : "menu";
}

/**
 * One person in the full bar's stack: their avatar laid over the quiet
 * Button that is the control, as the account's avatar is. The Button is named
 * by the person and their place. The person whom the reader follows carries
 * a ring in their colour.
 */
function PersonControl({
  input,
  person,
  buttonRef,
}: {
  input: PresenceSlotInput;
  person: BarPerson;
  buttonRef: (button: View | null) => void;
}) {
  const followed = input.following?.id === person.id;
  return (
    <MenuControl
      input={input}
      control={personControl(person.id)}
      label={person.name}
      trigger={({ open, toggle, anchor, control }) => (
        <span
          ref={anchor}
          className={
            "fo-presence-person" + (followed ? " fo-presence-followed" : "")
          }
          data-person-color={personColors[person.color]}
          title={personLabel(person)}
        >
          <Action
            label={person.name}
            accessibilityLabel={personLabel(person)}
            tone="quiet"
            size="sm"
            block
            singleLine
            expanded={open}
            hasPopup={personPopup(person)}
            disabled={input.reconnecting}
            onPress={toggle}
            testID="viewer-person"
            buttonRef={(button: View | null) => {
              control(button);
              buttonRef(button);
            }}
          />
          <PersonAvatar person={person} />
        </span>
      )}
    />
  );
}

/**
 * The full bar's people: three avatars at most, each overlapping the one
 * before it, then the count of the rest, which opens the list of them. When
 * the count goes while focus is on it or in its list, the last avatar takes
 * the focus.
 */
function FullStack({ input }: { input: PresenceSlotInput }) {
  const avatars = stackAvatars(input.people);
  const others = stackOthers(input.people);
  const count = "+" + String(others.length);
  const buttons = useRef(new Map<string, View>());
  const refocus = useRef(false);
  const last = avatars.at(-1)?.id;
  useLayoutEffect(() => {
    if (!refocus.current) return;
    refocus.current = false;
    if (last !== undefined) buttons.current.get(last)?.focus();
  });
  return (
    <span className="fo-presence-stack">
      {avatars.map((person) => (
        <PersonControl
          key={person.id}
          input={input}
          person={person}
          buttonRef={(button) => {
            if (button) buttons.current.set(person.id, button);
            else buttons.current.delete(person.id);
          }}
        />
      ))}
      {others.length > 0 && (
        <MenuControl
          input={input}
          control="others"
          label="People here"
          onFocusLost={() => {
            refocus.current = true;
          }}
          trigger={({ open, toggle, anchor, control }) => (
            <span
              ref={anchor}
              className="fo-presence-person"
              title={others.map(({ name }) => name).join(", ")}
            >
              <Action
                label={count}
                accessibilityLabel={
                  others.length === 1
                    ? "1 more person"
                    : String(others.length) + " more people"
                }
                tone="quiet"
                size="sm"
                block
                singleLine
                expanded={open}
                hasPopup="menu"
                disabled={input.reconnecting}
                onPress={toggle}
                testID="viewer-people-more"
                buttonRef={control}
              />
              <span
                className="fo-canvas-avatar fo-presence-avatar fo-presence-bar fo-presence-count"
                aria-hidden="true"
              >
                {count}
              </span>
            </span>
          )}
        />
      )}
    </span>
  );
}

/**
 * The compact bar's one control: the first avatar and the count of the
 * rest, which opens the list of everyone, or, for one person, their menu.
 */
function CompactControl({ input }: { input: PresenceSlotInput }) {
  const [first] = input.people;
  if (!first) return null;
  const alone = input.people.length === 1;
  const rest = input.people.length - 1;
  return (
    <MenuControl
      input={input}
      control="compact"
      label={alone ? first.name : "People here"}
      trigger={({ open, toggle, control }) => (
        <Action
          label={
            alone
              ? personLabel(first)
              : String(input.people.length) + " people here"
          }
          tone="quiet"
          size="sm"
          singleLine
          expanded={open}
          hasPopup={alone ? personPopup(first) : "menu"}
          disabled={input.reconnecting}
          onPress={toggle}
          testID="viewer-people"
          buttonRef={control}
          content={
            <span className="fo-presence-face">
              <PersonAvatar person={first} size="small" />
              {rest > 0 && (
                <span className="fo-presence-face-count">
                  {"+" + String(rest)}
                </span>
              )}
            </span>
          }
        />
      )}
    />
  );
}

/**
 * The people in the bar's end slot, before History on the full bar and
 * before More on the compact bar, in the order in which they arrived. The
 * compact bar draws the control that stops following in place of its
 * people's control, also while the person whom the reader follows is away
 * and nobody else is here. While the live channel reconnects, the people
 * wait, faded and disabled, after the retry glyph. A reader alone sees
 * nothing.
 */
export function PresenceSlot({ input }: { input: PresenceSlotInput }) {
  const compact = useCompactBar();
  const stop = compact && input.following !== undefined;
  if (input.people.length === 0 && !stop) return null;
  return (
    <span
      className={
        "fo-presence" + (input.reconnecting ? " fo-presence-waiting" : "")
      }
    >
      {input.reconnecting && <ReconnectStatus />}
      {!compact ? (
        <FullStack input={input} />
      ) : input.following ? (
        <CompactFollow person={input.following} onStop={input.onStop} />
      ) : (
        <CompactControl input={input} />
      )}
    </span>
  );
}
