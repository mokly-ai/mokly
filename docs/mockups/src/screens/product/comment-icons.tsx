import {
  AppWindow,
  CircleQuestionMark,
  Component,
  MessageCircle,
  SquareDashed,
  SquareDashedMousePointer,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { iconSize, iconStroke } from "./icons";

// status: "ahead" (comments)

/**
 * The glyphs of screen comments that the product's icon set has no name
 * for. They stay out of `icons.tsx`, whose map the application carries name
 * for name, until comments ship. Each is drawn as the product's icons are:
 * one family, one stroke width, the inherited text colour.
 *
 * `commentIcons` holds the glyphs that a registered Button draws: the
 * Comments control's speech bubble and Pick a part's pointer in a dashed
 * box. The thread's way back to the list draws the product's `back`.
 */
export const commentIcons = {
  comment: MessageCircle,
  pick: SquareDashedMousePointer,
} as const satisfies Record<string, LucideIcon>;

/**
 * The glyph of each kind of part that a thread is on: a component
 * instance, any other element, or the whole screen, and the mark of a
 * guessed place, and the pick's pointer, which its prompt draws.
 */
const glyphs = {
  instance: Component,
  element: SquareDashed,
  screen: AppWindow,
  guess: CircleQuestionMark,
  pick: SquareDashedMousePointer,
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
