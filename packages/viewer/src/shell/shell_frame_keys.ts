import { isActivationKeyName } from "@mokly/frame/internal";

import { readerActivation } from "./reader_activation.js";
import { SHELL_KEY_COMMANDS } from "./shell_key_table.js";
import { keyAvailable, type KeyCommand } from "./shell_keys.js";

/**
 * The frame keeps Enter and Space for its own controls, each key that cannot
 * act now, and each host key that the host does not mark for frames. A browser
 * without the activation API runs no host key from a frame, so the frame keeps
 * them all there.
 */
export function shellFrameKeys(
  commands: readonly KeyCommand[],
  singleKeys: boolean,
  hostTabs: readonly string[] = [],
): readonly string[] {
  const names = new Set<string>();
  const framesRunHostKeys = readerActivation() !== undefined;
  for (const command of commands) {
    if (command.place === "host" && !(command.frames && framesRunHostKeys))
      continue;
    for (const key of command.keys)
      if (
        keyAvailable(command, key, singleKeys, (tab) =>
          hostTabs.includes(tab),
        ) &&
        !isActivationKeyName(key.name)
      )
        names.add(key.name);
  }
  return [...names];
}

export const DEFAULT_SHELL_FRAME_KEYS = shellFrameKeys(
  SHELL_KEY_COMMANDS,
  true,
);
