import { keyCap } from "./key-cap.js";
import type { KeyTooltipProps } from "./key-tooltip.js";

/**
 * The tooltip of a control that has a key, as the pointer's hover or the
 * keyboard's focus shows it: the control's name and its key, on the ink
 * fill, above or below the control. The control names its key itself, in
 * `aria-keyshortcuts`, so assistive technology skips the tooltip.
 */
export function KeyTooltipView({
  keys,
  label,
  platform,
  side,
}: KeyTooltipProps) {
  return (
    <span aria-hidden="true" className="cv-tip" data-side={side}>
      {label}
      <keyCap.Component keys={keys} platform={platform} />
    </span>
  );
}
