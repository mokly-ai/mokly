import type { FrameEvent } from "../frame_adapter.js";

import type { ProbeSubscription } from "./runtime_types.js";

type CanvasKeyEvent = Extract<FrameEvent, { type: "canvas-key" }>;
type CanvasWheel = Extract<FrameEvent, { type: "canvas-wheel" }>;
type CanvasPinch = Extract<FrameEvent, { type: "canvas-pinch" }>;
type CanvasScroll = Extract<FrameEvent, { type: "canvas-scroll" }>;

/**
 * Map keys outside editable controls, including controls in another realm.
 * Without `shell`, map the canvas's zoom keys. With `shell`, map the keys of
 * the shell: Escape, and the search keys `/`, ⌘K and Ctrl+K. K is the key
 * that types k on a layout of Latin letters, and the key in K's place on
 * any other layout.
 */
export function canvasKey(
  event: Pick<
    KeyboardEvent,
    "key" | "code" | "shiftKey" | "ctrlKey" | "metaKey" | "altKey" | "target"
  >,
  shell?: boolean,
): CanvasKeyEvent["key"] | undefined {
  const target:
    (EventTarget & { localName?: string; isContentEditable?: boolean }) | null =
    event.target;
  const name = target?.localName;
  const { key, code, shiftKey, ctrlKey, metaKey } = event;
  // A target that is no element, such as the document, has neither field.
  if (
    event.altKey ||
    target?.isContentEditable ||
    name === "input" ||
    name === "select" ||
    name === "textarea"
  )
    return;
  if (ctrlKey || metaKey)
    return shell &&
      ctrlKey !== metaKey &&
      !shiftKey &&
      (/^[a-z]$/i.test(key) ? /k/i.test(key) : code === "KeyK")
      ? "search"
      : undefined;
  if (shell)
    return key === "/" ? "search" : key === "Escape" ? "escape" : undefined;
  if (shiftKey && code === "Digit0") return "zoom-100";
  if (shiftKey && code === "Digit1") return "fit";
  if (key === "+" || key === "=") return "zoom-in";
  if (key === "-") return "zoom-out";
}

type WebKitGesture = MouseEvent & { scale: number };

/**
 * The wheel, scroll and pinch input of a document, batched for one report of
 * a wheel or a scroll and one of a pinch per animation frame. A wheel with ⌘
 * or Ctrl zooms the canvas. A plain wheel, while forwarded, pans it in place
 * of the document's own scroll.
 */
export function canvasPointerInput(
  win: Window,
  Abort: typeof AbortController,
  schedule: () => void,
  emit: (event: CanvasWheel | CanvasPinch | CanvasScroll) => void,
) {
  const doc = win.document;
  const options = { capture: true, passive: false };
  let wheels: (CanvasWheel | CanvasScroll)[] = [];
  let pinch: CanvasPinch | undefined;
  let previousScale = 0;
  let zooming = false;
  let panning = false;
  let wheelListener: AbortController | undefined;

  // A wheel with ⌘ or Ctrl zooms, while subscribed. A plain wheel pans while
  // forwarded, and the document's listeners do not hear it either. Shift
  // turns a vertical pan horizontal, as on the canvas. A wheel adds to the
  // last batch of its kind and mode, and starts a new batch otherwise.
  const wheel = (event: WheelEvent) => {
    const zoom = event.ctrlKey || event.metaKey;
    const { deltaMode, deltaX, deltaY, clientX: x, clientY: y } = event;
    if (
      !(zoom ? zooming : panning) ||
      (deltaMode !== 0 && deltaMode !== 1 && deltaMode !== 2)
    )
      return;
    event.preventDefault();
    if (!zoom) event.stopImmediatePropagation();
    const swap = event.shiftKey && !deltaX;
    const next: CanvasWheel | CanvasScroll = zoom
      ? { type: "canvas-wheel", deltaY, deltaMode, x, y }
      : {
          type: "canvas-scroll",
          deltaX: swap ? deltaY : deltaX,
          deltaY: swap ? 0 : deltaY,
          deltaMode,
        };
    const last = wheels.at(-1);
    if (last?.type === next.type && last.deltaMode === deltaMode) {
      wheels.pop();
      next.deltaY += last.deltaY;
      if (next.type === "canvas-scroll")
        next.deltaX += (last as CanvasScroll).deltaX;
    }
    wheels.push(next);
    schedule();
  };
  const gesture = (event: Event) => {
    event.preventDefault();
    // The standard DOM types do not include WebKit's gesture event.
    const { type, scale, clientX: x, clientY: y } = event as WebKitGesture;
    if (!(scale > 0)) return;
    const baseline = type === "gesturestart" ? scale : previousScale;
    previousScale = type === "gestureend" || !baseline ? 0 : scale;
    if (!baseline) return;
    const factor = scale / baseline;
    if (factor === 1 && !pinch) return;
    pinch = { type: "canvas-pinch", scale: (pinch?.scale ?? 1) * factor, x, y };
    schedule();
  };
  return {
    __flush() {
      let next = wheels.shift();
      while (next && !next.deltaY && !(next as CanvasScroll).deltaX)
        next = wheels.shift();
      const gesture = pinch;
      pinch = undefined;
      if (wheels.length) schedule();
      if (next) emit(next);
      if (gesture && gesture.scale !== 1) emit(gesture);
    },
    __subscribe(events: readonly ProbeSubscription[]) {
      const toggle = (
        type: ProbeSubscription,
        names: readonly string[],
        listener: EventListener,
      ) => {
        const enabled = events.includes(type);
        const method = enabled ? "addEventListener" : "removeEventListener";
        for (const name of names) doc[method](name, listener, options);
        return !enabled;
      };
      zooming = events.includes("canvas-wheel");
      panning = events.includes("canvas-scroll");
      wheels = wheels.filter(({ type }) =>
        type === "canvas-wheel" ? zooming : panning,
      );
      if (!zooming && !panning) {
        // The old window can be cross-origin by the time the runtime disposes.
        wheelListener?.abort();
        wheelListener = undefined;
      } else if (!wheelListener) {
        wheelListener = new Abort();
        win.addEventListener("wheel", wheel, {
          ...options,
          signal: wheelListener.signal,
        });
      }
      if (
        toggle(
          "canvas-pinch",
          ["gesturestart", "gesturechange", "gestureend"],
          gesture,
        )
      ) {
        previousScale = 0;
        pinch = undefined;
      }
    },
  };
}
