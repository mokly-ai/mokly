/**
 * The selection on a canvas frame, which the frame holds over its document:
 * a signal outline with square handles, and a size tag below the middle. A
 * selected instance or element has eight handles, a tag above its top-left
 * corner that names it, and, where it has a left padding, a redline that
 * measures that padding from inside the border to the content, with its
 * value in a tag outside the box. An instance's tag names its component
 * after the component glyph. An element's tag names its tag and its first
 * class, such as `div.example-toolbar-actions`, after the element glyph. A
 * selected frame has a handle at each corner, and its own label names it,
 * so it draws no name tag and no redline.
 *
 * The box is in the CSS pixels of the frame's document, and the frame's
 * scale places it, so the outline follows each pan and zoom without a
 * render. The handles and the tags keep their size at every zoom, and the
 * redline's length follows the frame's scale. The tags follow the canvas's
 * one rule for fixed-size tags on a frame, and the redline hides while the
 * padding is too narrow on screen to read. The selection lets the pointer
 * through to the frame.
 */

import type { CSSProperties, Ref } from "react";

import { CanvasIcon } from "../icons/canvas-icons.js";

import { selectionPlace, type CanvasSelectionBox } from "./selection-box.js";

export { CanvasHoverOutline } from "./canvas-hover-outline.js";
export type { CanvasSelectionBox } from "./selection-box.js";

/**
 * The boxes of a drawn selection's marks that show, in CSS pixels from the
 * viewport: its outline, its handles, and its tags, for a host that places
 * the selection in view. A tag that the canvas hides gives no box.
 */
export function canvasSelectionBoxes(selection: Element): DOMRect[] {
  return [selection, ...selection.querySelectorAll("*")].flatMap((part) => {
    const box = part.getBoundingClientRect();
    return box.width > 0 || box.height > 0 ? [box] : [];
  });
}

/**
 * The handles of each kind: an instance's or an element's corners and sides,
 * a frame's corners.
 */
const HANDLES = {
  instance: ["nw", "n", "ne", "e", "se", "s", "sw", "w"],
  element: ["nw", "n", "ne", "e", "se", "s", "sw", "w"],
  frame: ["nw", "ne", "se", "sw"],
} as const;

export function CanvasSelection({
  border = 0,
  box,
  kind,
  name,
  padding,
  ref,
  size,
}: {
  /** The left border of the instance or element, where the redline starts. */
  border?: number | undefined;
  /** Where the outline stands. A frame's selection covers the whole frame. */
  box?: CanvasSelectionBox | undefined;
  kind: "element" | "frame" | "instance";
  /**
   * The instance's component, the element's tag and first class, such as
   * `a.firna-view`, or the frame's name.
   */
  name: string;
  /**
   * The left padding of the instance or element in whole CSS pixels, which
   * the redline measures.
   */
  padding?: number | undefined;
  /** Receives the selection, whose marks `canvasSelectionBoxes` measures. */
  ref?: Ref<HTMLDivElement> | undefined;
  /** The size that the size tag reads, in whole CSS pixels. */
  size: { width: number; height: number };
}) {
  const frame = kind === "frame";
  const place = box === undefined ? undefined : selectionPlace(box);
  const redline =
    frame || padding === undefined || padding <= 0
      ? undefined
      : ({
          "--mbk-selection-border": border,
          "--mbk-selection-padding": padding,
        } as CSSProperties);
  return (
    <div
      aria-label={`${name} selected, ${size.width} by ${size.height}`}
      className="mbk-canvas-selection mbk-reset"
      data-canvas-selection={kind}
      data-selection-box={box === undefined ? undefined : ""}
      ref={ref}
      role="img"
      style={place}
    >
      {HANDLES[kind].map((at) => (
        <span
          className="mbk-canvas-selection-handle mbk-reset"
          data-at={at}
          key={at}
        />
      ))}
      {frame ? null : (
        <span className="mbk-canvas-selection-name mbk-canvas-tag mbk-reset">
          <CanvasIcon
            name={kind === "element" ? "element" : "component"}
            size={11}
          />
          {name}
        </span>
      )}
      <span className="mbk-canvas-selection-size mbk-canvas-tag mbk-reset">
        {size.width} × {size.height}
      </span>
      {redline === undefined ? null : (
        <span
          className="mbk-canvas-selection-pad mbk-canvas-tag mbk-reset"
          style={redline}
        >
          <b className="mbk-reset">{padding}</b>
        </span>
      )}
    </div>
  );
}
