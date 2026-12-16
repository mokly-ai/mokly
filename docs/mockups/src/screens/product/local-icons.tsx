import {
  Cloud,
  Folder,
  FolderPlus,
  GitBranchPlus,
  Laptop,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { iconSize, iconStroke } from "./icons";

/**
 * The glyphs of local mode that the product's icon set has no name for. They
 * stay out of `icons.tsx`, whose map the application carries name for name,
 * until local mode ships. Each is drawn as the product's icons are: one
 * family, one stroke width, the inherited text colour, or the colour that a
 * state mark gives it.
 */
const glyphs = {
  local: Laptop,
  folder: Folder,
  add: FolderPlus,
  worktree: GitBranchPlus,
  cloud: Cloud,
} as const satisfies Record<string, LucideIcon>;

/** A glyph name of local mode. */
export type LocalGlyphName = keyof typeof glyphs;

/**
 * A decorative glyph beside the text that names it, so assistive technology
 * skips it.
 */
export function LocalGlyph({
  name,
  size = iconSize.row,
  color = "currentColor",
  strokeWidth = iconStroke,
}: {
  name: LocalGlyphName;
  size?: number;
  color?: string;
  strokeWidth?: number;
}) {
  const Glyph = glyphs[name];
  return (
    <Glyph size={size} strokeWidth={strokeWidth} color={color} aria-hidden />
  );
}
