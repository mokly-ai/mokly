import type { CanvasInputEvent } from "@mokly/frame/internal";
import type { CanvasCommand } from "@mokly/ui/canvas-stage";
import { COMPARE_MODES, type CompareMode } from "@mokly/ui/compare-modes";

import { inTextField, matchesShellKey } from "./shell_key_match.js";

export type FrameCanvasKey = Extract<
  CanvasInputEvent,
  { type: "canvas-key" }
>["key"];

export type ShellKeyDown = Pick<
  KeyboardEvent,
  | "altKey"
  | "code"
  | "ctrlKey"
  | "defaultPrevented"
  | "isComposing"
  | "key"
  | "metaKey"
  | "preventDefault"
  | "repeat"
  | "shiftKey"
  | "target"
>;

interface KeyBinding {
  name: string;
  singleCharacter: boolean;
  inTextField?: boolean;
}

interface CommandKeys {
  keys: readonly KeyBinding[];
  label: string;
  group: "General" | "Canvas" | "Changes";
  repeat: boolean;
  /** The command value that wire version 8 sends in place of a key name. */
  frameKey?: FrameCanvasKey;
}

type ShellKeyCommand = CommandKeys &
  (
    | { id: "search" | "escape"; place: "shell" }
    | { id: CanvasCommand; place: "canvas" }
    | { id: `compare-${CompareMode}`; place: "changes"; mode: CompareMode }
  );

function character(name: string): KeyBinding {
  return { name, singleCharacter: true };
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
    id: "zoom-in",
    keys: [character("+"), character("=")],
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

export interface ShellKeyActions {
  search?(): boolean;
  zoom?(command: CanvasCommand): boolean;
  compare?(mode: CompareMode): boolean;
  /** Selection keeps Escape's default action. An overlay can cancel it. */
  escape?(): boolean;
}

function run(command: ShellKeyCommand, actions: ShellKeyActions): boolean {
  switch (command.place) {
    case "shell":
      return actions[command.id]?.() ?? false;
    case "canvas":
      return actions.zoom?.(command.id) ?? false;
    case "changes":
      return actions.compare?.(command.mode) ?? false;
  }
}

/** Route a keydown to its first matching command and cancel it if it acts. */
export function routeShellKeyDown(
  event: ShellKeyDown,
  actions: ShellKeyActions,
): void {
  if (event.defaultPrevented || event.isComposing) return;
  const typing = inTextField(event.target);
  for (const command of SHELL_KEY_COMMANDS) {
    const key = command.keys.find(({ name }) => {
      // Compare modes still accept digits that a layout types with Shift.
      if (command.place === "changes" && event.shiftKey)
        return matchesShellKey(name, event, false);
      return matchesShellKey(name, event);
    });
    if (!key) continue;
    if (
      (!typing || key.inTextField) &&
      (!event.repeat || command.repeat) &&
      run(command, actions)
    )
      event.preventDefault();
    return;
  }
}

/** Route a forwarded command value through the same table as a keydown. */
export function routeFrameKey(
  key: FrameCanvasKey,
  actions: ShellKeyActions,
): void {
  const command = SHELL_KEY_COMMANDS.find(({ frameKey }) => frameKey === key);
  if (command) run(command, actions);
}
