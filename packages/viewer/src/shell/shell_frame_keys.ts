import { isActivationKeyName } from "@mokly/frame/internal";

import { SHELL_KEY_COMMANDS } from "./shell_key_table.js";
import type { KeyCommand } from "./shell_keys.js";

/**
 * The frame keeps Enter and Space for its own controls, and each host key
 * that the host does not mark for frames.
 */
export function shellFrameKeys(
  commands: readonly KeyCommand[],
  singleKeys: boolean,
): readonly string[] {
  const names = new Set<string>();
  for (const command of commands) {
    if (command.place === "host" && !command.frames) continue;
    for (const { name, singleCharacter } of command.keys)
      if ((singleKeys || !singleCharacter) && !isActivationKeyName(name))
        names.add(name);
  }
  return [...names];
}

export const DEFAULT_SHELL_FRAME_KEYS = shellFrameKeys(
  SHELL_KEY_COMMANDS,
  true,
);
