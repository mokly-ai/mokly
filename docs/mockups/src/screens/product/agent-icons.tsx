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
} from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";

import type { ToolKind } from "../../fixtures/agent-session";

import { iconSize, iconStroke } from "./icons";

/**
 * The glyphs of the agents panel and the New branch dialog that the
 * product's icon set has no name for. They stay out of `icons.tsx`, whose
 * map the application carries name for name, until the panel ships. Each is
 * drawn as the product's icons are: one family, one stroke width, the
 * inherited text colour.
 *
 * `agentIcons` holds the glyphs that a registered Button draws: Send, Stop
 * and the attach clip.
 */
export const agentIcons = {
  send: ArrowUp,
  stop: Square,
  attach: Paperclip,
} as const satisfies Record<string, LucideIcon>;

/** The glyph of each kind of tool call. */
const toolGlyphs = {
  read: FileText,
  search: Search,
  edit: FilePen,
  view: Eye,
  run: SquareTerminal,
} as const satisfies Record<ToolKind, LucideIcon>;

/** The glyphs that the panel's own parts draw beside their text. */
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
  arrow: ArrowRight,
  enter: CornerDownLeft,
  chevron: ChevronDown,
  disclosure: ChevronRight,
  back: ChevronLeft,
  newSession: MessageSquarePlus,
  file: File,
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
