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
  FilePlus,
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
  Wrench,
  X,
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
  arrow: ArrowRight,
  enter: CornerDownLeft,
} as const satisfies Record<string, LucideIcon>;

/** A glyph name of the Agent tab. */
export type AgentGlyphName = keyof typeof glyphs;

/**
 * A glyph beside the words that name it. The `@mokly/ui` parts put it in a
 * frame that assistive technology skips. The running glyph turns in the frame
 * that `agents-waits.css` draws.
 */
export function AgentIcon({
  name,
  size = iconSize.row,
}: {
  name: AgentGlyphName;
  size?: number;
}) {
  const Shape = glyphs[name];
  const shape = (
    <Shape
      size={size}
      strokeWidth={iconStroke}
      color="currentColor"
      aria-hidden
    />
  );
  return name === "running" ? (
    <span className="fo-agent-spinner">{shape}</span>
  ) : (
    shape
  );
}
