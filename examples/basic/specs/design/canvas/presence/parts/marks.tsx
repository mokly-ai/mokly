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

/**
 * Another person's pointer over a frame: the registered cursor with its tip
 * on the point, at the frame's scale. The host anchors each pointer to the
 * nearest frame, so a point past the frame's edge stands between frames.
 * `flip` puts the tag on the left of a pointer near the canvas's right
 * edge. Each cursor of a document takes its person's key as its instance.
 */
export function RemoteCursor({
  at,
  flip = false,
  person,
}: {
  at: FramePoint;
  flip?: boolean;
  person: CanvasPerson;
}) {
  const place: CSSProperties &
    Record<"--cv-cursor-x" | "--cv-cursor-y", number> = {
    "--cv-cursor-x": at.x,
    "--cv-cursor-y": at.y,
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
