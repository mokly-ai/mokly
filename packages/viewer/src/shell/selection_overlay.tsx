/**
 * The marks over a canvas frame, which `@mokly/ui/canvas-selection` draws:
 * the canvas selection over the frame that holds it, and the hover outline
 * over the frame under the pointer. A selected frame takes the frame's whole
 * box and its rounded size. A selected instance or element takes its box on
 * the frame, cut to the frame's edges, and its rounded size; the redline of
 * its left padding shows while the box's left edge stands on the frame. An
 * element is named by its tag and first class. The hover outline takes its
 * target's box, cut to the frame's edges, and the target's name.
 */

import type { ReactNode, Ref } from "react";

import {
  CanvasHoverOutline,
  CanvasSelection,
  type CanvasSelectionBox,
} from "@mokly/ui/canvas-selection";

import type { CanvasFrameSize } from "./canvas_frame_size.js";
import type { CanvasFramePlan } from "./canvas_frames.js";
import type { CanvasHoverOutline as HoverTarget } from "./canvas_hover_reader.js";
import type { CanvasSelected } from "./canvas_selection.js";
import type { BoxReading } from "./frame_box_reader.js";

/** The part of a box that stands on a frame of a size, if any. */
export function boxOnFrame(
  box: CanvasSelectionBox,
  size: CanvasFrameSize,
): CanvasSelectionBox | undefined {
  const left = Math.max(0, box.x);
  const top = Math.max(0, box.y);
  const right = Math.min(size.width, box.x + box.width);
  const bottom = Math.min(size.height, box.y + box.height);
  return right > left && bottom > top
    ? { x: left, y: top, width: right - left, height: bottom - top }
    : undefined;
}

/** The hover outline over a frame, if the pointer rests on its target there. */
export function hoverOverlay({
  hover,
  plan,
  ref,
  size,
}: {
  hover: HoverTarget | undefined;
  plan: CanvasFramePlan;
  /** Receives the drawn outline, such as for a highlight's scrim. */
  ref?: Ref<HTMLDivElement> | undefined;
  size: CanvasFrameSize;
}): ReactNode {
  if (hover?.frame !== plan.key) return undefined;
  const box = boxOnFrame(hover.box, size);
  return box ? (
    <CanvasHoverOutline
      box={box}
      kind={hover.kind}
      name={hover.name}
      {...(ref ? { ref } : {})}
    />
  ) : undefined;
}

/** What the selection draws over a frame, if the frame holds it. */
function selectionMarks({
  name,
  plan,
  reading,
  ref,
  selected,
  size,
}: {
  name: string | undefined;
  plan: CanvasFramePlan;
  reading: BoxReading | undefined;
  ref?: Ref<HTMLDivElement> | undefined;
  selected: CanvasSelected | undefined;
  size: CanvasFrameSize;
}): ReactNode {
  if (selected?.frame !== plan.key) return undefined;
  if (selected.kind === "frame")
    return (
      <CanvasSelection
        kind="frame"
        name={plan.label}
        ref={ref}
        size={{
          height: Math.round(size.height),
          width: Math.round(size.width),
        }}
      />
    );
  if (!reading || name === undefined) return undefined;
  const box = boxOnFrame(reading.box, size);
  if (!box) return undefined;
  const whole = box.x === reading.box.x;
  return (
    <CanvasSelection
      border={whole ? Math.round(reading.model?.border.left ?? 0) : undefined}
      box={box}
      kind={selected.kind}
      name={name}
      padding={whole ? reading.sizes?.padding.left : undefined}
      ref={ref}
      size={{
        height: Math.round(reading.box.height),
        width: Math.round(reading.box.width),
      }}
    />
  );
}

/**
 * What lies over a frame: the selection, if the frame holds it, and the
 * hover outline, if the pointer rests on its target there; none without
 * either.
 */
export function selectionOverlay({
  hover,
  hoverRef,
  name,
  plan,
  reading,
  ref,
  selected,
  size,
}: {
  /** The canvas's hover outline, on whichever frame it stands. */
  hover: HoverTarget | undefined;
  /** Receives the drawn hover outline, such as for a highlight's scrim. */
  hoverRef?: Ref<HTMLDivElement> | undefined;
  /**
   * The selected instance's component, or the selected element's tag and
   * first class.
   */
  name: string | undefined;
  plan: CanvasFramePlan;
  reading: BoxReading | undefined;
  /** Receives the drawn selection, such as for the sheet pan. */
  ref?: Ref<HTMLDivElement> | undefined;
  selected: CanvasSelected | undefined;
  size: CanvasFrameSize;
}): ReactNode {
  const selection = selectionMarks({
    name,
    plan,
    reading,
    ref,
    selected,
    size,
  });
  const outline = hoverOverlay({ hover, plan, ref: hoverRef, size });
  if (selection === undefined && outline === undefined) return undefined;
  return (
    <>
      {selection}
      {outline}
    </>
  );
}
