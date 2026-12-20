/**
 * The key table of the shell: each command with its label, its group of the
 * key sheet, its keys, and where it acts, in the order in which a keydown
 * matches them. `shell_keys.ts` routes a keydown through it, and the key
 * sheet and the key hints read it.
 */

import type { CanvasInputEvent } from "@mokly/frame/internal";
import type { CanvasCommand } from "@mokly/ui/canvas-stage";
import { COMPARE_MODES, type CompareMode } from "@mokly/ui/compare-modes";

export type FrameCanvasKey = Extract<
  CanvasInputEvent,
  { type: "canvas-key" }
>["key"];

/** A group of the key sheet. */
export type ShellKeyGroup =
  "General" | "Canvas" | "Frames" | "Panel" | "Catalogue" | "Changes";

export interface KeyBinding {
  name: string;
  singleCharacter: boolean;
  inTextField?: boolean;
  /** Whether the key sheet leaves the key out, as `=` beside `+`. */
  unlisted?: true;
}

interface CommandKeys {
  keys: readonly KeyBinding[];
  label: string;
  group: ShellKeyGroup;
  repeat: boolean;
  standaloneOnly?: true;
  /** The command value that wire version 8 sends in place of a key name. */
  frameKey?: FrameCanvasKey;
  /**
   * Whether a keydown for which it runs nothing can still match a later key
   * name. Zoom to selection never acts on the Changes tab, so a layout that
   * types 2 with Shift keeps compare mode 2 there.
   */
  yields?: true;
}

export type ShellKeyCommand = CommandKeys &
  (
    | { id: ShellAction; place: "shell" }
    | { id: CanvasCommand; place: "canvas" }
    | { id: `compare-${CompareMode}`; place: "changes"; mode: CompareMode }
  );

function character(name: string): KeyBinding {
  return { name, singleCharacter: true };
}

type ShellAction = Exclude<keyof ShellKeyActions, "compare" | "zoom">;

function shellCommand(
  id: ShellAction,
  label: string,
  group: CommandKeys["group"],
  key: KeyBinding,
  repeat = false,
): ShellKeyCommand {
  return { id, keys: [key], label, group, place: "shell", repeat };
}

/** Shifted digit bindings come before the characters the layout types. */
export const SHELL_KEY_COMMANDS: readonly ShellKeyCommand[] = [
  {
    id: "actual-size",
    keys: [character("Shift+0")],
    label: "Zoom to 100%",
    group: "Canvas",
    place: "canvas",
    repeat: false,
    frameKey: "zoom-100",
  },
  {
    id: "fit",
    keys: [character("Shift+1")],
    label: "Fit",
    group: "Canvas",
    place: "canvas",
    repeat: false,
    frameKey: "fit",
  },
  {
    ...shellCommand(
      "zoomToSelection",
      "Zoom to selection",
      "Canvas",
      character("Shift+2"),
    ),
    yields: true,
  },
  {
    id: "search",
    keys: [
      { name: "Mod+k", singleCharacter: false, inTextField: true },
      character("/"),
    ],
    label: "Search",
    group: "General",
    place: "shell",
    repeat: false,
    frameKey: "search",
  },
  {
    id: "keySheet",
    keys: [
      character("?"),
      { name: "Ctrl+Shift+?", singleCharacter: false, inTextField: true },
    ],
    label: "Keyboard shortcuts",
    group: "General",
    place: "shell",
    repeat: false,
  },
  {
    id: "zoom-in",
    keys: [character("+"), { ...character("="), unlisted: true }],
    label: "Zoom in",
    group: "Canvas",
    place: "canvas",
    repeat: true,
    frameKey: "zoom-in",
  },
  {
    id: "zoom-out",
    keys: [character("-")],
    label: "Zoom out",
    group: "Canvas",
    place: "canvas",
    repeat: true,
    frameKey: "zoom-out",
  },
  {
    id: "escape",
    keys: [{ name: "Escape", singleCharacter: false }],
    label: "Select parent or deselect",
    group: "Canvas",
    place: "shell",
    repeat: false,
    frameKey: "escape",
  },
  // A held Space keeps the hand, so its repeats cancel the page's scroll too.
  shellCommand(
    "holdHand",
    "Hold and drag to pan",
    "Canvas",
    { name: "Space", singleCharacter: false },
    true,
  ),
  shellCommand("nextPane", "Next pane", "General", {
    name: "F6",
    singleCharacter: false,
    inTextField: true,
  }),
  shellCommand("previousPane", "Previous pane", "General", {
    name: "Shift+F6",
    singleCharacter: false,
    inTextField: true,
  }),
  {
    ...shellCommand("appearance", "Appearance", "General", character("t")),
    standaloneOnly: true,
  },
  shellCommand("firstChild", "Select first child", "Canvas", {
    name: "Enter",
    singleCharacter: false,
  }),
  shellCommand("mobileFrames", "Mobile frames", "Frames", character("m")),
  shellCommand("desktopFrames", "Desktop frames", "Frames", character("d")),
  shellCommand("schemes", "Light and dark", "Frames", character("l")),
  shellCommand("highlight", "Highlight components", "Frames", character("h")),
  shellCommand("browse", "Browse", "Panel", character("b")),
  shellCommand("inspect", "Inspect", "Panel", character("i")),
  shellCommand("changes", "Changes", "Panel", character("c")),
  shellCommand("nextEntry", "Next entry", "Catalogue", character("n"), true),
  shellCommand(
    "previousEntry",
    "Previous entry",
    "Catalogue",
    character("Shift+n"),
    true,
  ),
  shellCommand("filter", "All or Changes", "Catalogue", character("Shift+c")),
  shellCommand("nextChange", "Next change", "Changes", character("n"), true),
  shellCommand(
    "previousChange",
    "Previous change",
    "Changes",
    character("Shift+n"),
    true,
  ),
  shellCommand("scrollTogether", "Scroll together", "Changes", character("s")),
  shellCommand("refresh", "Refresh comparison", "Changes", character("r")),
  ...COMPARE_MODES.map(([mode, label], index): ShellKeyCommand => ({
    id: `compare-${mode}`,
    keys: [character(String(index + 1))],
    label,
    group: "Changes",
    place: "changes",
    repeat: false,
    mode,
  })),
];

/** Every key the embedded shell owns, even when its command cannot act. */
export const EMBEDDED_SHELL_KEY_COMMANDS = SHELL_KEY_COMMANDS.filter(
  ({ standaloneOnly }) => !standaloneOnly,
);

/** The id of a command of the table. */
export type ShellKeyId = ShellKeyCommand["id"];

export interface ShellKeyActions {
  search?(): boolean;
  /** Open the key sheet. */
  keySheet?(): boolean;
  zoom?(command: CanvasCommand): boolean;
  compare?(mode: CompareMode): boolean;
  /** Selection keeps Escape's default action. An overlay can cancel it. */
  escape?(): boolean;
  zoomToSelection?(): boolean;
  /** Hold the canvas's hand, which a drag pans with, until Space is released. */
  holdHand?(): boolean;
  nextPane?(): boolean;
  previousPane?(): boolean;
  appearance?(): boolean;
  firstChild?(): boolean;
  mobileFrames?(): boolean;
  desktopFrames?(): boolean;
  schemes?(): boolean;
  highlight?(): boolean;
  browse?(): boolean;
  inspect?(): boolean;
  changes?(): boolean;
  nextEntry?(): boolean;
  previousEntry?(): boolean;
  filter?(): boolean;
  nextChange?(): boolean;
  previousChange?(): boolean;
  scrollTogether?(): boolean;
  refresh?(): boolean;
}
