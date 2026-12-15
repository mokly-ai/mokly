import { Action } from "../components/action";
import { Icon } from "../components/icons";
import { personColors } from "../presence/colors";

import { PersonAvatar } from "./presence-avatar";
import type { AvatarPerson } from "./presence-avatar";

/**
 * Whom the reader follows, and the way to stop. The live presence contract,
 * `docs/protocol/cloud/live-presence.md`, says which moves of the reader also
 * stop following.
 */
interface FollowProps {
  person: AvatarPerson;
  onStop: () => void;
}

/**
 * The full bar's chip, beside the publication pill after its badges: a box
 * with a full border in the person's colour and a faint tint of it, holding
 * the avatar, Following and the name, and Stop, which names the person for
 * assistive technology. A name too long for the bar ends with an ellipsis,
 * and its tooltip holds it whole.
 */
export function FollowChip({ person, onStop }: FollowProps) {
  return (
    <span
      className="fo-presence-follow"
      data-person-color={personColors[person.color]}
    >
      <PersonAvatar person={person} size="small" />
      <span
        className="fo-presence-follow-text"
        title={"Following " + person.name}
      >
        {"Following " + person.name}
      </span>
      <Action
        label="Stop"
        accessibilityLabel={"Stop following " + person.name}
        tone="quiet"
        size="sm"
        singleLine
        onPress={onStop}
        testID="viewer-follow-stop"
      />
    </span>
  );
}

/**
 * The compact bar's control in place of the people's control: one quiet
 * Button that draws the person's avatar in a ring of their colour and the
 * close glyph, with Following between them on a compact bar of at least
 * 30rem, and is named Stop following with the person's name.
 */
export function CompactFollow({ person, onStop }: FollowProps) {
  return (
    <span
      className="fo-presence-follow-compact"
      data-person-color={personColors[person.color]}
    >
      <Action
        label={"Stop following " + person.name}
        tone="quiet"
        size="sm"
        singleLine
        onPress={onStop}
        testID="viewer-follow-stop"
        content={
          <span className="fo-presence-follow-face">
            <PersonAvatar person={person} size="small" />
            <span className="fo-presence-follow-text fo-presence-follow-word">
              {"Following"}
            </span>
            <Icon name="close" size={14} />
          </span>
        }
      />
    </span>
  );
}
