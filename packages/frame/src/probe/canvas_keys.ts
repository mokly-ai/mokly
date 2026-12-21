import type { CanvasKeyEvent } from "../frame_adapter.js";
import {
  DEFAULT_CANVAS_KEYS,
  inTextField,
  matchesFrameKey,
  ownsActivationKey,
} from "../keyboard.js";

const ZOOM_KEYS: ReadonlySet<string> = new Set([
  "+",
  "=",
  "-",
  "Shift+0",
  "Shift+1",
]);

/** Send zoom keys on capture and give the document first use of other keys. */
export function canvasKeyInput(send: (event: CanvasKeyEvent) => void) {
  let keys: readonly string[] = DEFAULT_CANVAS_KEYS;
  const captured = new WeakSet<KeyboardEvent>();
  return {
    __setKeys(names: readonly string[]) {
      keys = names;
    },
    __forward(event: KeyboardEvent, capture: boolean) {
      if (captured.delete(event) && !capture) return;
      if (
        (!capture && event.defaultPrevented) ||
        event.isComposing ||
        inTextField(event)
      )
        return;
      const { key, code, shiftKey, ctrlKey, metaKey, repeat } = event;
      if (
        !keys.some(
          (name) =>
            (!capture || ZOOM_KEYS.has(name)) && matchesFrameKey(name, event),
        ) ||
        ((key === "Enter" || key === " ") && ownsActivationKey(event))
      )
        return;
      if (capture) captured.add(event);
      else if (key !== "Escape") event.preventDefault();
      send({
        type: "canvas-key",
        key,
        code,
        shift: shiftKey,
        mod: ctrlKey ? "ctrl" : metaKey ? "meta" : null,
        repeat,
      });
    },
  };
}
