import { elementMethods } from "../dom_methods.js";
import type { FrameEvent } from "../frame_adapter.js";
import type { PageDocument } from "../page_types.js";

type CanvasFocus = Extract<
  FrameEvent,
  { type: "canvas-focus" } | { type: "canvas-blur" }
>;

/** Report the document's focus once per change, at most once per frame. */
export function canvasFocus(
  doc: PageDocument,
  schedule: () => void,
  emit: (event: CanvasFocus) => void,
) {
  let subscribed = false;
  let pending = false;
  let last: boolean | null | undefined;
  return {
    __changed() {
      if (!subscribed) return;
      pending = true;
      schedule();
    },
    __subscribe(enabled: boolean) {
      if (enabled !== subscribed) {
        last = undefined;
        pending = enabled;
        if (enabled) schedule();
      }
      subscribed = enabled;
    },
    __flush() {
      if (!pending) return;
      pending = false;
      const visible = doc.hasFocus()
        ? !!doc.activeElement &&
          elementMethods(doc.defaultView!).matches.call(
            doc.activeElement,
            ":focus-visible",
          )
        : null;
      if (visible === last) return;
      last = visible;
      emit(
        visible === null
          ? { type: "canvas-blur" }
          : { type: "canvas-focus", visible },
      );
    },
  };
}
