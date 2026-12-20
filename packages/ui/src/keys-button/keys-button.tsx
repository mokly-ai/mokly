/**
 * The Keyboard shortcuts button, which opens the key sheet, so a reader
 * without the keys reaches the sheet and its switch. Beside the zoom pill it
 * is a raised 36px square in the pill's surface, ring and shadow; in the dock
 * of the compact layout it is a 44px control, which shows only on a device
 * whose primary pointer is fine. It names its key in `aria-keyshortcuts` and
 * in its key tooltip. A static depiction draws a link to the page that shows
 * the sheet, or a picture of the button.
 */

import { CanvasIcon } from "../icons/canvas-icons.js";
import { useKeyTooltip, type KeyHints } from "../key-tooltip/key-tooltip.js";

/** The button's name. */
const LABEL = "Keyboard shortcuts";

/** Where the button stands: beside the zoom pill, or in the dock. */
export type KeysButtonPresentation = "dock" | "pill";

export function KeysButton({
  href,
  keyHints,
  onPress,
  presentation,
}: {
  /** The address of a static depiction's page that shows the sheet. */
  href?: string | undefined;
  /** The button's keys, such as `?`. */
  keyHints?: KeyHints<"keys"> | undefined;
  /** Receives each press. Without it or `href`, the button is a picture. */
  onPress?: (() => void) | undefined;
  presentation: KeysButtonPresentation;
}) {
  const hint = useKeyTooltip({
    keys: keyHints?.keys.keys,
    label: LABEL,
    platform: keyHints?.platform,
  });
  const glyph = (
    <CanvasIcon name="keyboard" size={presentation === "dock" ? 19 : 17} />
  );
  const shared = {
    "aria-keyshortcuts": hint.keyShortcuts,
    "aria-label": LABEL,
    className: "mbk-keys-button mbk-reset",
    "data-keys-button": presentation,
  };
  if (onPress !== undefined)
    return (
      <>
        <button {...shared} {...hint.anchor} onClick={onPress} type="button">
          {glyph}
        </button>
        {hint.tooltip}
      </>
    );
  if (href !== undefined)
    return (
      <>
        <a {...shared} {...hint.anchor} href={href}>
          {glyph}
        </a>
        {hint.tooltip}
      </>
    );
  return (
    <span {...shared} role="img" title={LABEL}>
      {glyph}
    </span>
  );
}
