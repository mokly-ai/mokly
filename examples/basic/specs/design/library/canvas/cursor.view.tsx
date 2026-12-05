import { CanvasCursor } from "../../../../../../packages/ui/src/canvas-cursor/canvas-cursor.js";
import { personColorIndex } from "../schemas.js";

import type { CursorProps } from "./cursor.js";

/**
 * The shipped pointer of another person: the arrow in the person's colour
 * and their name in a tag of their colour below the arrow's tail, on its
 * right, or on its left for a pointer near the right edge of the visible
 * canvas. An agent's tag ends with the Agent badge. The pointer's tip is the
 * element's origin, so its caller places that point: a point of the frame at
 * the frame's scale, and beside the frame an offset in screen pixels from
 * the frame's edge. Assistive technology skips it; the people in the bar
 * name who is here.
 */
export function CursorView({
  agent = false,
  color,
  flip = false,
  name,
}: CursorProps) {
  return (
    <CanvasCursor
      flip={flip}
      person={{
        color: personColorIndex(color),
        kind: agent ? "agent" : "person",
        name,
      }}
    />
  );
}
