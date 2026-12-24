/**
 * Collapse all, the icon control in the column's head that closes every
 * section and folder of the tree. Its tooltip shows its name.
 */

import type { Ref } from "react";

import { CollapseAllIcon } from "../icons/icons.js";
import { useKeyTooltip } from "../key-tooltip/key-tooltip.js";

const LABEL = "Collapse all";

/**
 * Collapse all as a button, or, in a static depiction, as a picture of
 * itself.
 */
export function CollapseAll({
  onCollapseAll,
  operable,
  ref,
}: {
  onCollapseAll: (() => void) | undefined;
  operable: boolean;
  ref: Ref<HTMLButtonElement> | undefined;
}) {
  const hint = useKeyTooltip({
    control: "collapse",
    keyHints: undefined,
    label: LABEL,
    side: "below",
  });
  if (!operable)
    return (
      <span
        aria-label={LABEL}
        className="mbk-nav-collapse mbk-reset"
        data-mokly-collapse=""
        role="img"
        title={LABEL}
      >
        <CollapseAllIcon />
      </span>
    );
  return (
    <>
      <button
        {...hint.anchor}
        aria-label={LABEL}
        className="mbk-nav-collapse mbk-reset"
        data-mokly-collapse=""
        onClick={() => onCollapseAll?.()}
        ref={ref}
        title={hint.tooltip ? undefined : LABEL}
        type="button"
      >
        <CollapseAllIcon />
      </button>
      {hint.tooltip}
    </>
  );
}
