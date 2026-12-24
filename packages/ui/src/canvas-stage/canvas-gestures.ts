/**
 * The reader's gestures on the canvas: a drag around the frames pans it, and
 * a press without movement stays a click; the wheel and a two-finger
 * trackpad scroll pan it; ⌘ or Ctrl with the wheel, a trackpad pinch, which
 * arrives as a wheel event with Ctrl, Safari's gesture events, and a
 * two-finger touch pinch zoom it about the pointer or the pinch. One finger
 * on a touch screen pans. A frame's document is its own page, so its wheel
 * and swipes never reach these listeners: a host forwards a frame's zoom
 * input through the handle instead. Over a frame whose page takes no input,
 * the input reaches the canvas: there the wheel pans and a pinch zooms, and a
 * press, a drag, or a swipe that starts there moves nothing. A press that
 * starts on the hand ends when the hand ends, also while its button stays
 * down, so it moves nothing after that.
 */

import { bindGesturePinch } from "./canvas-gesture-pinch.js";
import type { CanvasPoint } from "./canvas-view.js";

/** What the canvas does for each gesture. */
export interface CanvasGestureHandlers {
  /**
   * Whether a press on a target moves nothing alone, such as over a frame
   * whose page takes no input. A second pointer still makes a pinch.
   */
  holds(target: EventTarget | null): boolean;
  /** Whether a press on a target starts no pan, such as on a control. */
  ignores(target: EventTarget | null): boolean;
  /** Whether a press on a target starts on the hand. */
  onHand(target: EventTarget | null): boolean;
  /** Move the section by a distance in CSS pixels. */
  pan(dx: number, dy: number): void;
  /** Mark that the wheel moved the canvas, before it moves. */
  wheeled(): void;
  /** Mark the canvas while the reader drags it. */
  panning(active: boolean): void;
  /** Multiply the zoom by a factor about a canvas point. */
  zoomBy(factor: number, point: CanvasPoint): void;
  /** Zoom for a wheel distance in CSS pixels about a canvas point. */
  zoomWheel(deltaY: number, point: CanvasPoint): void;
}

/** How far a press moves before it is a drag, in CSS pixels. */
const DRAG_THRESHOLD = 4;

/** CSS pixels in one wheel line, for a wheel that counts lines. */
const LINE_HEIGHT = 16;

/**
 * A wheel distance in CSS pixels: a wheel `deltaMode` of 0 counts pixels, 1
 * counts lines of 16 pixels, and 2 counts pages of `pageHeight` pixels.
 */
export function wheelPixels(
  delta: number,
  deltaMode: number,
  pageHeight: number,
): number {
  if (deltaMode === 1) return delta * LINE_HEIGHT;
  if (deltaMode === 2) return delta * pageHeight;
  return delta;
}

interface Drag {
  /** Whether the press started on the hand, whose end ends the press. */
  hand: boolean;
  /** Whether the press started where it moves nothing alone. */
  held: boolean;
  id: number;
  moved: boolean;
  start: { x: number; y: number };
}

function distance(
  first: { x: number; y: number },
  second: { x: number; y: number },
): number {
  return Math.hypot(first.x - second.x, first.y - second.y);
}

function middle(
  first: { x: number; y: number },
  second: { x: number; y: number },
): { x: number; y: number } {
  return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}

/** The gestures of one canvas element. */
export interface CanvasGestures {
  /**
   * End the press that started on the hand, moved or not: it moves nothing
   * more, and its release makes no click that the canvas swallows.
   */
  endHandPress(): void;
  /** Remove every listener. */
  unbind(): void;
}

/**
 * Bind the gestures of one canvas element. `handlers` gives the current
 * handlers at each event.
 */
export function bindCanvasGestures(
  canvas: HTMLElement,
  handlers: () => CanvasGestureHandlers,
): CanvasGestures {
  const pointers = new Map<number, { x: number; y: number }>();
  let drag: Drag | undefined;
  let swallowClick = false;
  const local = (point: { x: number; y: number }): CanvasPoint => {
    const bounds = canvas.getBoundingClientRect();
    return { x: point.x - bounds.left, y: point.y - bounds.top };
  };

  const down = (event: PointerEvent) => {
    swallowClick = false;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if (handlers().ignores(event.target)) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 1)
      drag = {
        hand: handlers().onHand(event.target),
        held: handlers().holds(event.target),
        id: event.pointerId,
        moved: false,
        start: { x: event.clientX, y: event.clientY },
      };
    else if (drag) drag.moved = true;
  };

  const move = (event: PointerEvent) => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const current = { x: event.clientX, y: event.clientY };
    const other = [...pointers].find(([id]) => id !== event.pointerId)?.[1];
    if (other) {
      pointers.set(event.pointerId, current);
      const before = middle(previous, other);
      const after = middle(current, other);
      const span = distance(previous, other);
      handlers().pan(after.x - before.x, after.y - before.y);
      if (span > 0)
        handlers().zoomBy(distance(current, other) / span, local(after));
      return;
    }
    if (!drag || drag.id !== event.pointerId || drag.held) return;
    if (!drag.moved) {
      // The press keeps its place until it travels far enough to drag, so
      // the drag then moves the section by the whole distance.
      if (distance(drag.start, current) < DRAG_THRESHOLD) return;
      drag.moved = true;
      canvas.setPointerCapture(event.pointerId);
      handlers().panning(true);
    }
    pointers.set(event.pointerId, current);
    handlers().pan(current.x - previous.x, current.y - previous.y);
  };

  // The one end of a press: at its release, which swallows the click after a
  // drag, and when the hand that it started on ends. Nothing then stays to
  // swallow: Chromium sends no click, because the press's target left, and
  // Safari and Firefox send the click to the canvas, which reports no empty
  // click for a press that started on the hand (`use-canvas-empty-click.ts`).
  // The canvas keeps that press's pointer until the button goes up, so its
  // moves reach no frame's page, and they move nothing.
  const end = (press: Drag, released: boolean) => {
    pointers.delete(press.id);
    if (press.moved) handlers().panning(false);
    if (!released && !canvas.hasPointerCapture(press.id)) {
      try {
        canvas.setPointerCapture(press.id);
      } catch {
        // A pointer that the browser no longer reports has nothing to keep.
      }
    }
    swallowClick = released && press.moved;
    drag = undefined;
  };

  const up = (event: PointerEvent) => {
    if (!pointers.has(event.pointerId)) return;
    if (drag?.id === event.pointerId) end(drag, true);
    else pointers.delete(event.pointerId);
  };

  // A drag ends without the click that its release would make.
  const click = (event: MouseEvent) => {
    if (!swallowClick) return;
    swallowClick = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const wheel = (event: WheelEvent) => {
    event.preventDefault();
    handlers().wheeled();
    const dx = wheelPixels(event.deltaX, event.deltaMode, canvas.clientHeight);
    const dy = wheelPixels(event.deltaY, event.deltaMode, canvas.clientHeight);
    if (event.ctrlKey || event.metaKey)
      handlers().zoomWheel(dy, local({ x: event.clientX, y: event.clientY }));
    else if (event.shiftKey && dx === 0) handlers().pan(-dy, 0);
    else handlers().pan(-dx, -dy);
  };

  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("click", click, true);
  canvas.addEventListener("wheel", wheel, { passive: false });
  const unbindPinch = bindGesturePinch(
    canvas,
    (factor, point) => handlers().zoomBy(factor, point),
    local,
    () => pointers.size > 1,
  );
  return {
    endHandPress: () => {
      if (drag?.hand) end(drag, false);
    },
    unbind: () => {
      unbindPinch();
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("click", click, true);
      canvas.removeEventListener("wheel", wheel);
      if (drag?.moved) handlers().panning(false);
    },
  };
}
