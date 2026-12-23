import {
  ArrowRight,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Circle,
  Coins,
  Component,
  CornerDownLeft,
  Eye,
  File,
  FileImage,
  FilePen,
  FileText,
  GitBranch,
  ImageOff,
  LoaderCircle,
  MessageSquare,
  MessageSquareText,
  PanelsTopLeft,
  Paperclip,
  RotateCw,
  Search,
  Sparkles,
  Square,
  SquareDashedMousePointer,
  SquareTerminal,
  Upload,
  X,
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
  file: File,
  /** The kinds of an attached file, and a picture whose thumbnail failed. */
  picture: FileImage,
  text: FileText,
  pictureOff: ImageOff,
  /** An attachment chip's Remove and Try again, and the drop zone. */
  remove: X,
  retry: RotateCw,
  drop: Upload,
  /** What the context chip of a message names: an element, an instance or a screen. */
  element: SquareDashedMousePointer,
  instance: Component,
  screen: PanelsTopLeft,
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
