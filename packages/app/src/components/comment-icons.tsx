import {
  AppWindow,
  CircleCheck,
  CircleDashed,
  Component,
  EyeOff,
  MessageCircle,
  MousePointer2,
  Scan,
  TriangleAlert,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { iconSize, iconStroke } from "./icons";

/**
 * The glyphs of screen comments that the product's icon set has no name
 * for, the same glyphs that the catalogue draws from
 * `docs/mockups/src/screens/product/comment-icons.tsx`. They stay out of
 * `icons.tsx`, whose map the catalogue's carries name for name. Each is
 * drawn as the product's icons are: one family, one stroke width, the
 * inherited text colour.
 *
 * `commentIcons` holds the glyphs that a registered Button draws: the
 * Comments tab's speech bubble, which the compact dock draws, Pick a part's
 * pointer and Resolve's circled check. The thread's way back to the list
 * draws the product's `back`, and Post comment and Reply the agents panel's
 * `send`.
 */
export const commentIcons = {
  comment: MessageCircle,
  pick: MousePointer2,
  resolve: CircleCheck,
} as const satisfies Record<string, LucideIcon>;

/**
 * The glyph of each kind of part that a thread is on: a component
 * instance, any other element, or the whole screen; the glyph of a part
 * that the shown publication does not have; the warning mark of a guessed
 * place; the mark of a view that the stage hides; and the pick's pointer.
 */
const glyphs = {
  instance: Component,
  element: Scan,
  screen: AppWindow,
  away: CircleDashed,
  guess: TriangleAlert,
  hidden: EyeOff,
  pick: MousePointer2,
  comment: MessageCircle,
} as const satisfies Record<string, LucideIcon>;

/** A glyph name of the comments' own parts. */
export type CommentGlyphName = keyof typeof glyphs;

/**
 * A decorative glyph beside the text that names it, so assistive technology
 * skips it.
 */
export function CommentGlyph({
  name,
  size = iconSize.row,
}: {
  name: CommentGlyphName;
  size?: number;
}) {
  const Shape = glyphs[name];
  return (
    <Shape
      size={size}
      strokeWidth={iconStroke}
      color="currentColor"
      aria-hidden
    />
  );
}
