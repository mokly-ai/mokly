/**
 * Whom the reader follows, and the way to stop. The full bar draws a chip
 * beside the publication pill: a full border in the person's colour around
 * a faint tint of it, the avatar, Following and the name, and Stop. The
 * compact bar draws one control in place of the people's control: the
 * avatar in a ring of the person's colour and the close glyph, with
 * Following between them on a compact bar of at least 30rem. Each control
 * is named Stop following and the person's name, and a press stops
 * following.
 */

import { CanvasIcon } from "../icons/canvas-icons.js";
import {
  PersonAvatar,
  personColorStyle,
  type Person,
} from "../person-avatar/person-avatar.js";

export function FollowBar({
  compact = false,
  onStop,
  person,
}: {
  /** Whether the bar draws the compact bar's one control. */
  compact?: boolean | undefined;
  /** Hears of a press on Stop, which stops following. */
  onStop(): void;
  /** The person whom the reader follows. */
  person: Pick<Person, "color" | "name">;
}) {
  const label = `Stop following ${person.name}`;
  if (compact)
    return (
      <button
        aria-label={label}
        className="mbk-follow-bar mbk-reset"
        data-compact=""
        onClick={onStop}
        style={personColorStyle(person.color)}
        title={label}
        type="button"
      >
        <PersonAvatar person={person} size="small" />
        <span className="mbk-follow-bar-word mbk-reset">Following</span>
        <CanvasIcon name="close" size={14} />
      </button>
    );
  return (
    <span
      className="mbk-follow-bar mbk-reset"
      style={personColorStyle(person.color)}
    >
      <PersonAvatar person={person} size="small" />
      <span className="mbk-follow-bar-text mbk-reset">
        Following {person.name}
      </span>
      <button
        aria-label={label}
        className="mbk-follow-bar-stop mbk-reset"
        onClick={onStop}
        type="button"
      >
        Stop
      </button>
    </span>
  );
}
