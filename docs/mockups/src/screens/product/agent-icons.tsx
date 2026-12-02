import {
  ArrowUp,
  Check,
  Circle,
  Coins,
  GitCommitHorizontal,
  GitPullRequestArrow,
  LoaderCircle,
  Sparkles,
  Square,
  SquareMousePointer,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { iconSize, iconStroke } from "./icons";

/**
 * The glyphs of the agents panel that the product's icon set has no name
 * for. They stay out of `icons.tsx`, whose map the application carries name
 * for name, until the panel ships. Each is drawn as the product's icons are:
 * one family, one stroke width, the inherited text colour.
 *
 * `agentIcons` holds the glyphs that a registered Button draws: the agent
 * control in the bar, Send, Stop and the pick control of the composer.
 */
export const agentIcons = {
  agent: Sparkles,
  send: ArrowUp,
  stop: Square,
  pick: SquareMousePointer,
} as const satisfies Record<string, LucideIcon>;

/** The glyphs that the panel's own parts draw beside their text. */
const glyphs = {
  ...agentIcons,
  done: Check,
  running: LoaderCircle,
  next: Circle,
  credits: Coins,
  commit: GitCommitHorizontal,
  pullRequest: GitPullRequestArrow,
} as const satisfies Record<string, LucideIcon>;

/** A glyph name of the panel. */
export type AgentGlyphName = keyof typeof glyphs;

/**
 * A decorative glyph beside the text that names it, so assistive technology
 * skips it.
 */
export function AgentGlyph({
  name,
  size = iconSize.row,
}: {
  name: AgentGlyphName;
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
