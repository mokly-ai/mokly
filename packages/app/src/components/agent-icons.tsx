import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Coins,
  CornerDownLeft,
  Eye,
  File,
  FilePen,
  FilePlus,
  FileText,
  GitBranch,
  LoaderCircle,
  MessageSquare,
  MessageSquarePlus,
  MessageSquareText,
  Paperclip,
  Search,
  Sparkles,
  Square,
  SquareTerminal,
  Wrench,
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import { iconSize, iconStroke } from "./icons";

/**
 * The glyphs of the Agent tab that the product's icon set has no name for,
 * the same glyphs that the catalogue draws from
 * `docs/mockups/src/screens/product/agent-icons.tsx`. They stay out of
 * `icons.tsx`, whose map the catalogue's carries name for name. Each is drawn
 * as the product's icons are: one family, one stroke width, the inherited
 * text colour.
 *
 * `agentIcons` holds the glyphs that an `Action` draws: Send, Stop and the
 * attach clip.
 */
export const agentIcons = {
  send: ArrowUp,
  stop: Square,
  attach: Paperclip,
} as const satisfies Record<string, LucideIcon>;

/** The glyph of each kind of a turn's step. */
const toolGlyphs = {
  read: FileText,
  search: Search,
  create: FilePlus,
  edit: FilePen,
  run: SquareTerminal,
  computer: Eye,
  other: Wrench,
} as const satisfies Record<string, LucideIcon>;

/** The glyphs that the tab's own parts draw beside their text. */
const glyphs = {
  ...agentIcons,
  ...toolGlyphs,
  agent: Sparkles,
  chat: MessageSquare,
  message: MessageSquareText,
  running: LoaderCircle,
  done: Check,
  next: Circle,
  credits: Coins,
  branch: GitBranch,
  chevron: ChevronDown,
  disclosure: ChevronRight,
  back: ChevronLeft,
  newSession: MessageSquarePlus,
  file: File,
  arrow: ArrowRight,
  enter: CornerDownLeft,
} as const satisfies Record<string, LucideIcon>;

/** A glyph name of the Agent tab. */
export type AgentGlyphName = keyof typeof glyphs;

/**
 * A glyph beside the words that name it. The `@mokly/ui` parts put it in a
 * frame that assistive technology skips.
 */
export function AgentIcon({
  name,
  size = iconSize.row,
  color = "currentColor",
}: {
  name: AgentGlyphName;
  size?: number;
  /**
   * The ink of a glyph whose box sets no text colour, such as a row of a
   * menu, which gives its own. Others inherit the text colour.
   */
  color?: string;
}) {
  const Shape = glyphs[name];
  return (
    <Shape size={size} strokeWidth={iconStroke} color={color} aria-hidden />
  );
}
