import { KeyTooltip } from "../../../../../packages/ui/src/key-tooltip/key-tooltip.js";

import type { KeyTooltipProps } from "./key-tooltip.js";
import { keyName } from "./key_table.js";

/**
 * The shipped tooltip of a control that has a key, as the pointer's hover or
 * the keyboard's focus shows it: the control's name and its key, on the ink
 * fill, centred above or below the control that holds it. The control names
 * its key itself, in `aria-keyshortcuts`, so assistive technology skips the
 * tooltip.
 */
export function KeyTooltipView({
  keys,
  label,
  platform,
  side,
}: KeyTooltipProps) {
  return (
    <KeyTooltip
      keyName={keyName(keys)}
      label={label}
      platform={platform}
      side={side}
    />
  );
}
