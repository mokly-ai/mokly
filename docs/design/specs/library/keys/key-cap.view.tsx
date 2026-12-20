import { KeyCap } from "../../../../../packages/ui/src/key-cap/key-cap.js";

import type { KeyCapProps } from "./key-cap.js";
import { keyName } from "./key_table.js";

/**
 * The shipped caps of one chord: a cap for each key, modifiers first, with
 * the drawn ⌘, ⌃ and ⇧ of an Apple platform or the words of the others. A
 * single-character chord carries the mark that the key sheet dims while its
 * switch turns single-key shortcuts off.
 */
export function KeyCapView({ keys, platform }: KeyCapProps) {
  return <KeyCap name={keyName(keys)} platform={platform} />;
}
