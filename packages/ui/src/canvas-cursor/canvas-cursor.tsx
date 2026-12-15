/**
 * Other people's pointers on the canvas. `CanvasCursor` draws one pointer:
 * the arrow in the person's colour, with a ring of the surface, and the
 * person's name in a tag of that colour below the arrow's tail, on its right
 * or, with `flip`, on its left. An agent's tag ends with the Agent badge. The
 * arrow's tip is the part's origin.
 *
 * `CanvasCursors` is the layer of the pointers over the stage, the visible
 * canvas between the floating panels and above the zoom pill. It stands the
 * tip of each pointer on its point of the stage, and it puts a tag on the
 * left of its arrow where the tag on the right would pass the stage's right
 * edge, so that a floating panel does not cut it. The pointers keep their
 * size at every zoom and let the pointer through. Assistive technology skips
 * them, because the host names the people.
 */

import { useLayoutEffect, useRef, useState, type Ref } from "react";

import {
  personColorStyle,
  type Person,
} from "../person-avatar/person-avatar.js";

/** The room from the arrow's tip to the start of a tag on its right. */
const TAG_START = 15;

/** No pointer stands with its tag on the left. */
const NONE: ReadonlySet<string> = new Set();

export function CanvasCursor({
  flip = false,
  person,
  tagRef,
}: {
  /** Whether the tag stands on the left of the arrow. */
  flip?: boolean | undefined;
  person: Person;
  /** Receives the tag, such as for the layer that measures it. */
  tagRef?: Ref<HTMLSpanElement> | undefined;
}) {
  return (
    <span
      aria-hidden="true"
      className="mbk-canvas-cursor mbk-reset"
      data-flip={flip ? "" : undefined}
      style={personColorStyle(person.color)}
    >
      <svg
        className="mbk-canvas-cursor-arrow mbk-reset"
        height="22"
        viewBox="0 0 20 22"
        width="20"
      >
        <path d="M2.6 2.2 17 9.9l-6.3 1.8-2.9 6.5z" />
      </svg>
      <span className="mbk-canvas-cursor-tag mbk-reset" ref={tagRef}>
        <span className="mbk-canvas-cursor-name mbk-reset">{person.name}</span>
        {person.kind === "agent" ? (
          <span className="mbk-canvas-cursor-agent mbk-reset">Agent</span>
        ) : null}
      </span>
    </span>
  );
}

/** One pointer on the stage: whose it is, and where its tip stands. */
export interface CanvasCursorPlace {
  /** Unique among the layer's pointers, such as the tab that sends it. */
  id: string;
  person: Person;
  /** The tip's point, in CSS pixels from the stage's top left. */
  x: number;
  y: number;
}

/** Whether two sets hold the same names. */
function sameNames(first: ReadonlySet<string>, second: ReadonlySet<string>) {
  return first.size === second.size && [...first].every((id) => second.has(id));
}

/**
 * The layer of the pointers, which fills the stage. A tag that would pass
 * the layer's right edge on the right of its arrow stands on the left.
 */
export function CanvasCursors({
  cursors,
}: {
  cursors: readonly CanvasCursorPlace[];
}) {
  const layer = useRef<HTMLDivElement>(null);
  const tags = useRef(new Map<string, HTMLSpanElement>());
  const [flipped, setFlipped] = useState(NONE);
  // A tag keeps its width on either side, so one reading of each tag after
  // each render decides its side.
  useLayoutEffect(() => {
    const width = layer.current?.clientWidth ?? 0;
    const next = new Set<string>();
    for (const cursor of cursors) {
      const tag = tags.current.get(cursor.id);
      if (tag && cursor.x + TAG_START + tag.offsetWidth > width)
        next.add(cursor.id);
    }
    setFlipped((current) => (sameNames(current, next) ? current : next));
  });
  return (
    <div
      aria-hidden="true"
      className="mbk-canvas-cursors mbk-reset"
      data-canvas-cursors=""
      ref={layer}
    >
      {cursors.map((cursor) => {
        const flip = flipped.has(cursor.id);
        return (
          <span
            className="mbk-canvas-cursor-place mbk-reset"
            data-flip={flip ? "" : undefined}
            key={cursor.id}
            style={{ left: cursor.x, top: cursor.y }}
          >
            <CanvasCursor
              flip={flip}
              person={cursor.person}
              tagRef={(tag) => {
                if (!tag) return;
                tags.current.set(cursor.id, tag);
                return () => {
                  tags.current.delete(cursor.id);
                };
              }}
            />
          </span>
        );
      })}
    </div>
  );
}
