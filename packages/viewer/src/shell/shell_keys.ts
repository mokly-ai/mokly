import {
  inTextField,
  matchesShellKey,
  ownsActivationKey,
} from "@mokly/frame/internal";

import type { HostKeyCommand } from "./host_keys.js";
import {
  SHELL_KEY_COMMANDS,
  type FrameCanvasKey,
  type KeyBinding,
  type ShellKeyActions,
  type ShellKeyCommand,
} from "./shell_key_table.js";

export type { FrameCanvasKey } from "./shell_key_table.js";

export type KeyCommand = ShellKeyCommand | HostKeyCommand;

export type ShellKeyDown = Pick<
  KeyboardEvent,
  | "altKey"
  | "code"
  | "composedPath"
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

export interface ShellKeyDownActions extends ShellKeyActions {
  /** Whether the entry's right panel offers this host tab. */
  offersHostTab?(tab: string): boolean;
}

/**
 * Whether the switch lets a key act, and the right panel offers the tab that
 * a host key opens. The router and the key list of the frames ask it alike,
 * so a frame keeps each key that this rule refuses.
 */
export function keyAvailable(
  command: KeyCommand,
  { singleCharacter }: KeyBinding,
  singleKeys: boolean,
  offersHostTab?: (tab: string) => boolean,
): boolean {
  if (!singleKeys && singleCharacter) return false;
  return (
    command.place !== "host" ||
    command.tab === undefined ||
    offersHostTab?.(command.tab) === true
  );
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

/**
 * Route the matched key to its first available command. While single-key
 * shortcuts are off, a single-character key runs nothing and keeps its
 * default action.
 */
export function routeShellKeyDown(
  event: ShellKeyDown,
  actions: ShellKeyDownActions,
  singleKeys = true,
  commands: readonly KeyCommand[] = SHELL_KEY_COMMANDS,
  frameKeys?: readonly string[],
): void {
  if (event.defaultPrevented || event.isComposing) return;
  const typing = inTextField(event);
  let matchedName: string | undefined;
  for (const command of commands) {
    const key = command.keys.find(({ name }) => {
      if (frameKeys && !frameKeys.includes(name)) return false;
      // Compare modes still accept digits that a layout types with Shift.
      if (command.place === "changes" && event.shiftKey)
        return matchesShellKey(name, event, false);
      return matchesShellKey(name, event);
    });
    if (
      !key ||
      (command.place !== "host" &&
        matchedName !== undefined &&
        key.name !== matchedName)
    )
      continue;
    // The same name can have a command in another tab. A different name
    // keeps its lower matching priority even when the first command is
    // absent, unless that command yields.
    matchedName = key.name;
    // A frame's list lacks such a key, so a later match acts in both places.
    if (!keyAvailable(command, key, singleKeys, actions.offersHostTab))
      continue;
    if (typing && !key.inTextField) return;
    if (event.repeat && !command.repeat) return;
    if (
      (event.key === "Enter" || event.key === " ") &&
      ownsActivationKey(event)
    )
      return;
    if (command.place === "host") {
      event.preventDefault();
      command.run();
      return;
    }
    if (!run(command, actions)) {
      if (command.yields) matchedName = undefined;
      continue;
    }
    event.preventDefault();
    return;
  }
}

/**
 * Route a forwarded command value through the same table as a keydown. While
 * single-key shortcuts are off, a command whose every key is a
 * single-character key runs nothing, as Zoom in from `+`.
 */
export function routeFrameKey(
  key: FrameCanvasKey,
  actions: ShellKeyActions,
  singleKeys = true,
): void {
  const command = SHELL_KEY_COMMANDS.find(({ frameKey }) => frameKey === key);
  if (!command) return;
  if (
    !singleKeys &&
    command.keys.every(({ singleCharacter }) => singleCharacter)
  )
    return;
  run(command, actions);
}
