/**
 * The hover outline on a canvas frame: what a click at the pointer would
 * select, an element or an instance, while the pointer rests over it. A 1px
 * signal outline stands at the target's box, with the target's name in a
 * soft tag above its top-left corner, after the glyph of its kind. It has no
 * handles, no size tag, and no redline, so it reads apart from the
 * selection.
 *
 * The box is placed as the selection's box, and the tag follows the canvas's
 * one rule for fixed-size tags on a frame. The outline and its tag let the
 * pointer through to the frame, so the click reaches the frame's document.
 * The outline is hidden from assistive technology: it follows the pointer,
 * and the click's outcome names itself in the selection and in Inspect.
 */

import type { Ref } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

import { selectionPlace, type CanvasSelectionBox } from "./selection-box.js";

export function CanvasHoverOutline({
  box,
  kind,
  name,
  ref,
}: {
  /** The target's box, in the CSS pixels of the frame's document. */
  box: CanvasSelectionBox;
  /** What a click selects: an element, or a component's instance. */
  kind: "element" | "instance";
  /** The element's tag and first class, or the instance's component. */
  name: string;
  /** Receives the outline, whose name tag lies inside it. */
  ref?: Ref<HTMLDivElement> | undefined;
}) {
  return (
    <div
      aria-hidden="true"
      className="mbk-canvas-hover mbk-reset"
      data-canvas-hover={kind}
      ref={ref}
      style={selectionPlace(box)}
    >
      <span className="mbk-canvas-hover-name mbk-canvas-tag mbk-reset">
        <CanvasIcon
          name={kind === "element" ? "element" : "component"}
          size={11}
        />
        {name}
      </span>
    </div>
  );
}
