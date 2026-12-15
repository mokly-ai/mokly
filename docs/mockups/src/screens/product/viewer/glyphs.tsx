import { CircleCheck, Eye, Link, LocateFixed } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { iconSize, iconStroke } from "../icons";

/**
 * The viewer's glyphs that the product's icon set has no name for: Share's
 * link in More, the success glyph of the Mokly check, and Go to and Follow
 * in a person's menu. Each is drawn
 * exactly as the product's icons are, from the same family at one stroke
 * width in the inherited text colour, and assistive technology skips it,
 * because the label beside it names the action.
 */
function Glyph({ shape: Shape, size }: { shape: LucideIcon; size: number }) {
  return (
    <Shape
      size={size}
      strokeWidth={iconStroke}
      color="currentColor"
      aria-hidden
    />
  );
}

/** Share's glyph: a link. */
export function ShareGlyph({ size = iconSize.row }: { size?: number }) {
  return <Glyph shape={Link} size={size} />;
}

/**
 * The success glyph of a check that concluded `success`: a tick in a circle,
 * which the check's sheet fills with the signal colour.
 */
export function SuccessGlyph({ size = iconSize.row }: { size?: number }) {
  return <Glyph shape={CircleCheck} size={size} />;
}

/** Go to's glyph: a target, the place that a person looks at. */
export function GoToGlyph({ size = iconSize.row }: { size?: number }) {
  return <Glyph shape={LocateFixed} size={size} />;
}

/** Follow's glyph: an eye, the view that keeps in step with a person's. */
export function FollowGlyph({ size = iconSize.row }: { size?: number }) {
  return <Glyph shape={Eye} size={size} />;
}
