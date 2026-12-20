import { pointer } from "../canvas/pointer.js";

import { keyTooltip } from "./key-tooltip.js";
import type { KeyRow } from "./key_table.js";

/**
 * The hover of a control that has a key, which its caller places inside the
 * control: the mouse pointer on the control, and the tooltip with the
 * command's name and its first chord. A Canvas artboard draws an Apple
 * platform, as its top bar's ⌘K does.
 */
export function KeyHint({
  row,
  side,
}: {
  row: KeyRow;
  side: "above" | "below";
}) {
  const [chord] = row.chords;
  return (
    <>
      {chord === undefined ? null : (
        <keyTooltip.Component
          keys={chord}
          label={row.label}
          platform="apple"
          side={side}
        />
      )}
      <pointer.Component kind="mouse" />
    </>
  );
}
