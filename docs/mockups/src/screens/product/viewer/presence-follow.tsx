import type { PresencePerson } from "../../../fixtures/presence";
import { Icon } from "../icons";
import { Action } from "../page-parts";

import { PersonAvatar } from "./presence-person";

/**
 * Whom the reader follows, and the way to stop. The full bar draws it beside
 * the publication pill, because following moved the reader to that
 * publication, and because the bar keeps its centre in the middle, so a part
 * in the end slot takes twice its width from the centre. The compact bar
 * draws it in place of the people's control. A pan, a zoom, a press on
 * another screen or a key press also stops following.
 */

/**
 * The full bar's chip: a box with a full border in the person's colour and a
 * faint tint of it, holding the avatar, Following and the name, and Stop,
 * which names the person for assistive technology.
 */
export function FollowChip({ person }: { person: PresencePerson }) {
  return (
    <span className="fo-presence-follow" data-person-color={person.color}>
      <PersonAvatar person={person} size="small" />
      <span className="fo-presence-follow-text">
        {"Following " + person.name}
      </span>
      <Action
        instance="viewer-follow-stop"
        label="Stop"
        whole={"Stop following " + person.name}
        tone="quiet"
        size="sm"
        singleLine
      />
    </span>
  );
}

/**
 * The compact bar's control: one quiet Button that draws the person's avatar
 * in a ring of their colour and the close glyph, and is named Stop following
 * with the person's name. A press stops following. A compact bar of at least
 * 30rem also draws Following between them. A phone's bar has no room for the
 * word beside the pill, and a touch target is 44px tall, so the control
 * draws no box of its own.
 */
export function CompactFollow({ person }: { person: PresencePerson }) {
  return (
    <span
      className="fo-presence-follow-compact"
      data-person-color={person.color}
    >
      <Action
        instance="viewer-follow-stop-compact"
        label={"Stop following " + person.name}
        tone="quiet"
        size="sm"
        singleLine
        content={
          <span className="fo-presence-follow-face">
            <PersonAvatar person={person} size="small" />
            <span className="fo-presence-follow-text fo-presence-follow-word">
              Following
            </span>
            <Icon name="close" size={14} />
          </span>
        }
      />
    </span>
  );
}
