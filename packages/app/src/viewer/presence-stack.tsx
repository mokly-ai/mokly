import { Action } from "../components/action";
import { personColors } from "../presence/colors";

import { useCompactBar } from "./bar-width";
import { PersonAvatar } from "./presence-avatar";
import { MenuControl, ReconnectStatus } from "./presence-control";
import type { PresenceSlotInput } from "./presence-control";
import { CompactFollow } from "./presence-follow";
import { personLabel } from "./presence-menu";
import type { BarPerson } from "./presence-menu";

/** How many avatars the full bar draws before the count of the rest. */
const fullStack = 3;

/**
 * One person in the full bar's stack: their avatar laid over the quiet
 * Button that is the control, as the account's avatar is. The Button is named
 * by the person and their place. The person whom the reader follows carries
 * a ring in their colour.
 */
function PersonControl({
  input,
  person,
}: {
  input: PresenceSlotInput;
  person: BarPerson;
}) {
  const followed = input.following?.id === person.id;
  return (
    <MenuControl
      input={input}
      control={"person:" + person.id}
      target={{ kind: "person", id: person.id }}
      label={person.name}
      trigger={(open, toggle) => (
        <span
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
            hasPopup="menu"
            disabled={input.reconnecting}
            onPress={toggle}
            testID="viewer-person"
          />
          <PersonAvatar person={person} />
        </span>
      )}
    />
  );
}

/**
 * The full bar's people: three avatars at most, each overlapping the one
 * before it, then the count of the rest, which opens the list of them.
 */
function FullStack({ input }: { input: PresenceSlotInput }) {
  const others = input.people.slice(fullStack);
  const count = "+" + String(others.length);
  return (
    <span className="fo-presence-stack">
      {input.people.slice(0, fullStack).map((person) => (
        <PersonControl key={person.id} input={input} person={person} />
      ))}
      {others.length > 0 && (
        <MenuControl
          input={input}
          control="others"
          target={{ kind: "people", ids: others.map(({ id }) => id) }}
          label="People here"
          trigger={(open, toggle) => (
            <span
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
      target={
        alone
          ? { kind: "person", id: first.id }
          : { kind: "people", ids: input.people.map(({ id }) => id) }
      }
      label={alone ? first.name : "People here"}
      trigger={(open, toggle) => (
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
          hasPopup="menu"
          disabled={input.reconnecting}
          onPress={toggle}
          testID="viewer-people"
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
 * people's control. While the live channel reconnects, the people wait,
 * faded and disabled, after the retry glyph. A reader alone sees nothing.
 */
export function PresenceSlot({ input }: { input: PresenceSlotInput }) {
  const compact = useCompactBar();
  if (input.people.length === 0) return null;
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
