import { mockLink } from "@mokly/mokly";

import { KeysButton } from "../../../../../packages/ui/src/keys-button/keys-button.js";

import { KeyHint } from "./key_hint.js";
import { keyName, keyRow } from "./key_table.js";
import type { KeysButtonProps } from "./keys-button.js";

/** The button's key, as its `aria-keyshortcuts` names it. */
const HINTS = {
  keys: { keys: keyRow("keys").chords.map(keyName) },
  platform: "apple",
  singleKeys: true,
} as const;

/**
 * The shipped button that opens the key sheet, so a reader without the keys
 * reaches the sheet and its switch: a raised square beside the zoom pill, in
 * the pill's surface, ring and shadow, or a 44px control in the dock of a
 * narrow window. It names its key, `?`, in `aria-keyshortcuts` and in its
 * tooltip, which a hover draws over it. A static artboard runs no script, so
 * it links to the artboard that shows the sheet, and a button without one is
 * a picture of itself.
 */
export function KeysButtonView({
  destination,
  hint,
  presentation,
}: KeysButtonProps) {
  return (
    <span className="cv-keys-button-place" data-presentation={presentation}>
      <KeysButton
        href={destination === undefined ? undefined : mockLink(destination)}
        keyHints={HINTS}
        presentation={presentation}
      />
      {hint ? <KeyHint row={keyRow("keys")} side="above" /> : null}
    </span>
  );
}
