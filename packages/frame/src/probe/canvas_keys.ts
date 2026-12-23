import type {
  CanvasKeyEvent,
  EarlierCanvasKeyEvent,
} from "../frame_adapter.js";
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

/** The fixed commands that versions 9 and 8 report on capture or after bubbling. */
function earlierKey(
  event: KeyboardEvent,
  capture: boolean,
): EarlierCanvasKeyEvent["key"] | undefined {
  const target = event.target as (HTMLElement & EventTarget) | null;
  const name = target?.localName;
  if (
    event.altKey ||
    target?.isContentEditable ||
    name === "input" ||
    name === "select" ||
    name === "textarea"
  )
    return;
  const { key, code, shiftKey, ctrlKey, metaKey } = event;
  if (ctrlKey || metaKey) {
    if (
      !capture &&
      ctrlKey !== metaKey &&
      !shiftKey &&
      (/^[a-z]$/i.test(key) ? /k/i.test(key) : code === "KeyK")
    )
      return "search";
    return;
  }
  if (!capture) {
    if (key === "/") return "search";
    if (key === "Escape") return "escape";
    return;
  }
  if (shiftKey && code === "Digit0") return "zoom-100";
  if (shiftKey && code === "Digit1") return "fit";
  if (key === "+" || key === "=") return "zoom-in";
  if (key === "-") return "zoom-out";
}

/** Send zoom keys on capture and give the document first use of other keys. */
export function canvasKeyInput(
  send: (event: CanvasKeyEvent | EarlierCanvasKeyEvent) => void,
  earlier = false,
) {
  let keys: readonly string[] = DEFAULT_CANVAS_KEYS;
  const captured = new WeakSet<KeyboardEvent>();
  return {
    __setKeys(names: readonly string[]) {
      keys = names;
    },
    __forward(event: KeyboardEvent, capture: boolean) {
      if (earlier) {
        const key =
          (capture || !event.defaultPrevented) && earlierKey(event, capture);
        if (!key) return;
        if (key === "search") event.preventDefault();
        send({ type: "canvas-key", key });
        return;
      }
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
