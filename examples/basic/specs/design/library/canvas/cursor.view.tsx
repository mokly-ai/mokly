import type { CursorProps } from "./cursor.js";

/**
 * Another person's pointer on a frame: the arrow in the person's colour with
 * a ring of the surface, and their name in a tag of their colour below the
 * arrow's tail, on its right, or on its left for a pointer near the canvas's
 * right edge. An agent's tag ends with the Agent badge. The pointer's tip is
 * the element's origin, so its caller places that point at the frame's
 * scale. It keeps its size at every zoom, as a selection's marks do, and
 * lets the pointer through. It is a depiction of somebody else's pointer, so
 * assistive technology skips it; the people in the bar name who is here.
 */
export function CursorView({
  agent = false,
  color,
  flip = false,
  name,
}: CursorProps) {
  return (
    <span
      aria-hidden="true"
      className="cv-cursor"
      data-cv-flip={flip ? "" : undefined}
      data-cv-person={color}
    >
      <svg
        className="cv-cursor-arrow"
        height="22"
        viewBox="0 0 20 22"
        width="20"
      >
        <path d="M2.6 2.2 17 9.9l-6.3 1.8-2.9 6.5z" />
      </svg>
      <span className="cv-cursor-tag">
        {name}
        {agent ? <em className="cv-cursor-agent">Agent</em> : null}
      </span>
    </span>
  );
}
