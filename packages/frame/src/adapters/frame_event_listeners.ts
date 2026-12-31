import type { FrameEvent } from "../frame_adapter.js";

import { FrameError } from "./frame_error.js";

/** Report host callback failures without interrupting synchronous delivery. */
export function notifyFrameListeners(
  win: Pick<Window, "reportError">,
  listeners: ReadonlySet<(event: FrameEvent) => void>,
  event: FrameEvent,
): void {
  for (const listener of [...listeners]) {
    try {
      listener(event);
    } catch (error) {
      win.reportError(error);
    }
  }
}

export function mountedFrameListeners(
  win: Window,
  initial: ((event: FrameEvent) => void) | undefined,
  changed: () => void,
  disposed: () => boolean,
) {
  const listeners = new Set(initial ? [initial] : []);
  const remove = (listener: (event: FrameEvent) => void) => () => {
    if (listeners.delete(listener) && !listeners.size && !disposed()) changed();
  };
  return {
    get listening() {
      return listeners.size > 0;
    },
    notify: (event: FrameEvent) => notifyFrameListeners(win, listeners, event),
    subscribe(listener: (event: FrameEvent) => void) {
      if (disposed()) throw new FrameError("disposed");
      if (listener === initial) {
        initial = undefined;
        return remove(listener);
      }
      const subscription = (event: FrameEvent) => listener(event);
      const first = !listeners.size;
      listeners.add(subscription);
      if (first) changed();
      return remove(subscription);
    },
    clear() {
      listeners.clear();
      initial = undefined;
    },
  };
}
