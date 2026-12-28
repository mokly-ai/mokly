import { targetOf } from "../dom_methods.js";
import type { FrameEvent } from "../frame_adapter.js";
import type { PageDocument, PageWindow } from "../page_types.js";

import { coordinate } from "./values.js";

type CanvasPointer = Extract<FrameEvent, { type: "canvas-pointer" }>;

/** Keep the viewport point and report time across usage updates of a document. */
export interface CanvasPointerState {
  __point?: { x: number; y: number } | null;
  __last?: number;
}

export function canvasPointer(
  win: PageWindow,
  doc: PageDocument,
  state: CanvasPointerState,
  schedule: () => void,
  emit: (event: CanvasPointer) => void,
) {
  let subscribed = false;
  let pending = false;
  const changed = () => {
    if (!subscribed) return;
    pending = true;
    schedule();
  };
  return {
    __move(event: PointerEvent, outside: boolean) {
      if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
      // Capturing pointerleave also hears exits from descendants.
      const target = targetOf(event);
      if (
        outside &&
        target !== doc.getRootNode() &&
        target !== doc.documentElement
      )
        return;
      state.__point = outside ? null : { x: event.clientX, y: event.clientY };
      changed();
    },
    __scroll: changed,
    __subscribe(enabled: boolean) {
      subscribed = enabled;
      pending = enabled;
      if (enabled) schedule();
    },
    __flush(time: number) {
      if (!pending) return;
      if (time - (state.__last ?? -Infinity) < 1000 / 60) {
        schedule();
        return;
      }
      pending = false;
      const { scrollX, scrollY } = win;
      const point = state.__point;
      const x = point ? point.x + scrollX : null;
      const y = point ? point.y + scrollY : null;
      if (
        !coordinate(scrollX, -1000000) ||
        !coordinate(scrollY, -1000000) ||
        (point && (!coordinate(x, -1000000) || !coordinate(y, -1000000)))
      )
        return;
      state.__last = time;
      emit({ type: "canvas-pointer", x, y, scrollX, scrollY });
    },
  };
}
