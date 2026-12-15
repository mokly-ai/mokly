import type { CSSProperties } from "react";

import { cursor } from "../../../library/canvas/cursor.js";
import { selection } from "../../../library/canvas/selection.js";
import { useDesignInstance } from "../../../library/composition.js";
import { instanceSize, type CanvasInstance } from "../../parts/instances.js";
import { SelectionPlace } from "../../parts/selection.js";

import type { CanvasPerson } from "./people.js";

/** A point in a frame's document, in its CSS pixels from its origin. */
export interface FramePoint {
  x: number;
  y: number;
}

/** An offset in screen pixels, which keep their size at every zoom. */
export interface ScreenOffset {
  dx: number;
  dy: number;
}

/** The offset of a pointer over its frame. */
const ON_POINT: ScreenOffset = { dx: 0, dy: 0 };

/**
 * Another person's pointer on a frame: the registered cursor with its tip on
 * the point, at the frame's scale, and then moved by the offset in screen
 * pixels. The host anchors each pointer to the nearest frame, and the point
 * stays inside that frame's area, so a pointer between frames is a point of
 * the frame's edge and an offset into the gap, which keeps its distance from
 * the frame at every zoom. `flip` puts the tag on the left of a pointer near
 * the canvas's right edge. Each cursor of a document takes its person's key
 * as its instance.
 */
export function RemoteCursor({
  at,
  flip = false,
  offset = ON_POINT,
  person,
}: {
  at: FramePoint;
  flip?: boolean;
  offset?: ScreenOffset;
  person: CanvasPerson;
}) {
  const place: CSSProperties &
    Record<`--cv-cursor-${"dx" | "dy" | "x" | "y"}`, number> = {
    "--cv-cursor-x": at.x,
    "--cv-cursor-y": at.y,
    "--cv-cursor-dx": offset.dx,
    "--cv-cursor-dy": offset.dy,
  };
  return (
    <span
      className="cv-cursor-place"
      data-cv-flip={flip ? "" : undefined}
      style={place}
    >
      <cursor.Component
        moklyInstance={useDesignInstance(`cursor-${person.key}`)}
        name={person.name}
        color={person.color}
        {...(flip ? { flip } : {})}
      />
    </span>
  );
}

/**
 * Another person's selection of an instance: the registered selection's form
 * for another person, over the instance's box at the frame's scale.
 */
export function RemoteSelection({
  instance,
  person,
}: {
  instance: CanvasInstance;
  person: CanvasPerson;
}) {
  return (
    <SelectionPlace box={instance.box}>
      <selection.Component
        moklyInstance={useDesignInstance(`selection-${person.key}`)}
        name={instance.component}
        {...instanceSize(instance)}
        person={person.name}
        color={person.color}
      />
    </SelectionPlace>
  );
}
