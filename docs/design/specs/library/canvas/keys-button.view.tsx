import { mockLink } from "@mokly/mokly";

import { useCurrentPage } from "../../parts/design_navigation.js";
import { KeyHint } from "../controls/key_hint.js";
import { keyRow } from "../controls/key_table.js";

import { CanvasGlyph } from "./glyphs.js";
import type { KeysButtonProps } from "./keys-button.js";

/** The button's name, which its tooltip shows with its key. */
const LABEL = "Keyboard shortcuts";

/**
 * The button that opens the key sheet, so a reader without the keys reaches
 * the sheet and its switch: a raised square beside the zoom pill, in the
 * pill's surface, ring and shadow, or a 44px control in the dock of a
 * narrow window. It names its key, `?`, in `aria-keyshortcuts` and in its
 * tooltip. A static artboard runs no script, so it links to the artboard
 * that shows the sheet, and a button without one is a picture of itself.
 */
export function KeysButtonView({
  destination,
  hint,
  presentation,
}: KeysButtonProps) {
  const current = useCurrentPage();
  const glyph = (
    <CanvasGlyph name="keyboard" size={presentation === "dock" ? 19 : 17} />
  );
  const tip = hint ? <KeyHint row={keyRow("keys")} side="above" /> : null;
  if (destination === undefined)
    return (
      <span
        aria-label={LABEL}
        className="cv-keys-button"
        data-presentation={presentation}
        role="img"
      >
        {glyph}
        {tip}
      </span>
    );
  return (
    <a
      aria-current={current(destination)}
      aria-keyshortcuts="?"
      aria-label={LABEL}
      className="cv-keys-button"
      data-presentation={presentation}
      href={mockLink(destination)}
    >
      {glyph}
      {tip}
    </a>
  );
}
