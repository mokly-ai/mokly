/**
 * The drag of a panel's resize separator. A drag starts with the primary
 * pointer, captures it, and reports each width that the pointer asks for. It
 * ends once: on its pointer's release, cancel, or lost capture, or when the
 * separator stops taking the drag because it unmounts or turns into the
 * picture of its grip. Its end clears the shell's resize mark, and it keeps
 * a width only when the drag changed the width, so a press without a move
 * saves nothing.
 */

import { useEffect, useRef, type PointerEvent } from "react";

import type { ResizeActions } from "./panel-resize.js";

/** One drag: its pointer, where it started, and whether it changed the width. */
interface DragSession {
  changed: boolean;
  pointer: number;
  start: number;
  width: number;
}

/** The pointer handlers of a separator that a drag resizes. */
export interface PanelDragHandlers {
  onLostPointerCapture(event: PointerEvent<HTMLDivElement>): void;
  onPointerCancel(event: PointerEvent<HTMLDivElement>): void;
  onPointerDown(event: PointerEvent<HTMLDivElement>): void;
  onPointerMove(event: PointerEvent<HTMLDivElement>): void;
  onPointerUp(event: PointerEvent<HTMLDivElement>): void;
}

export function usePanelDrag({
  actions,
  direction,
  maximum,
  minimum,
  operable,
  width,
}: {
  actions: ResizeActions;
  /** The sign of a move to the right: 1 for a right edge, -1 for a left. */
  direction: 1 | -1;
  maximum: number;
  minimum: number;
  /** Whether the separator takes a drag. */
  operable: boolean;
  /** The shown width, in pixels. */
  width: number;
}): PanelDragHandlers {
  const drag = useRef<DragSession | undefined>(undefined);
  // The width to keep: the shown width, or the bounded width of a drag that
  // the host has not shown yet.
  const currentWidth = useRef(width);
  currentWidth.current = width;
  const latest = useRef(actions);
  latest.current = actions;
  const resizable = operable && actions.onWidth !== undefined;

  const end = () => {
    const session = drag.current;
    if (!session) return;
    drag.current = undefined;
    latest.current.onResizing?.(false);
    if (session.changed) latest.current.onWidthCommit?.(currentWidth.current);
  };
  // A separator that stops taking the drag ends it, as a release would.
  useEffect(() => end, [resizable]);

  const finish = (event: PointerEvent<HTMLDivElement>) => {
    if (drag.current?.pointer !== event.pointerId) return;
    const handle = event.currentTarget;
    if (handle.hasPointerCapture(event.pointerId))
      handle.releasePointerCapture(event.pointerId);
    end();
  };
  return {
    onLostPointerCapture: finish,
    onPointerCancel: finish,
    onPointerDown(event) {
      if (!resizable || !event.isPrimary || event.button !== 0) return;
      event.preventDefault();
      drag.current = {
        changed: false,
        pointer: event.pointerId,
        start: event.clientX,
        width,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      latest.current.onResizing?.(true);
    },
    onPointerMove(event) {
      const session = drag.current;
      if (!resizable || session?.pointer !== event.pointerId) return;
      const next = session.width + (event.clientX - session.start) * direction;
      const bounded = Math.round(Math.max(minimum, Math.min(maximum, next)));
      if (!session.changed && bounded === session.width) return;
      session.changed = true;
      currentWidth.current = bounded;
      latest.current.onWidth?.(next);
    },
    onPointerUp: finish,
  };
}
