/**
 * The canvas input that a frame's document forwards, under the
 * [frame canvas input contract](../../../../docs/protocol/mokly-frame-canvas-input.md).
 * ⌘ or Ctrl with the wheel and a pinch zoom the canvas about their point.
 * A point arrives in CSS pixels of
 * the frame's visible viewport, before the canvas scales the frame, so it
 * maps to the page through the frame's box on screen.
 */

import type { RefObject } from "react";

import type { FrameEvent, FrameMount, MountedFrame } from "@mokly/frame";
import type { CanvasInputEvent } from "@mokly/frame/internal";
import {
  wheelPixels,
  wheelZoom,
  type CanvasStageHandle,
} from "@mokly/ui/canvas-stage";

/** Hears the canvas input of a frame's document, with the frame element. */
export type CanvasInputListener = (
  event: CanvasInputEvent,
  frame: HTMLIFrameElement,
) => void;

type FrameCanvasSettings = Required<
  Pick<FrameMount, "canvasKeys" | "canvasScroll">
>;

/** Send only the settings that changed since the frame last received them. */
export function updateCanvasSettings(
  mounted: MountedFrame,
  previous: FrameCanvasSettings,
  current: FrameCanvasSettings,
): void {
  if (previous.canvasScroll !== current.canvasScroll)
    void mounted.canvasScroll?.(current.canvasScroll).catch(() => {});
  if (previous.canvasKeys !== current.canvasKeys)
    void mounted.canvasKeys?.(current.canvasKeys).catch(() => {});
}

/** The wheel and pinch input that a frame forwards to its canvas. */
export type CanvasGestureEvent = Extract<
  CanvasInputEvent,
  { type: "canvas-pinch" | "canvas-scroll" | "canvas-wheel" }
>;

/** What the route reads of the canvas: the canvas and its handle. */
export interface CanvasInputTarget {
  canvas: RefObject<Pick<HTMLElement, "clientHeight"> | null>;
  handle: RefObject<CanvasStageHandle | null>;
}

const CANVAS_INPUT: ReadonlySet<FrameEvent["type"]> = new Set([
  "canvas-blur",
  "canvas-focus",
  "canvas-key",
  "canvas-pinch",
  "canvas-press",
  "canvas-scroll",
  "canvas-wheel",
] satisfies CanvasInputEvent["type"][]);

/** Whether a frame event is canvas input, which no other listener reads. */
export function isCanvasInput(event: FrameEvent): event is CanvasInputEvent {
  return CANVAS_INPUT.has(event.type);
}

/**
 * A point of a frame's visible viewport on the page: the frame's box on
 * screen, past its border, at the scale at which the canvas draws it.
 */
export function framePagePoint(
  frame: HTMLIFrameElement,
  point: { x: number; y: number },
): { x: number; y: number } {
  const box = frame.getBoundingClientRect();
  const scaleX = frame.offsetWidth > 0 ? box.width / frame.offsetWidth : 1;
  const scaleY = frame.offsetHeight > 0 ? box.height / frame.offsetHeight : 1;
  return {
    x: box.left + (frame.clientLeft + point.x) * scaleX,
    y: box.top + (frame.clientTop + point.y) * scaleY,
  };
}

/**
 * Move the canvas for one forwarded gesture of a frame.
 * The plain wheel of a frame that is not active pans the canvas as
 * the canvas's own wheel does. A wheel and a pinch zoom by their factor
 * about their point in `frame`, or about the stage's centre without a
 * frame. A wheel counts its lines and pages as the canvas's own wheel does.
 */
export function routeFrameInput(
  target: CanvasInputTarget,
  event: CanvasGestureEvent,
  frame: HTMLIFrameElement | null,
): void {
  const handle = target.handle.current;
  if (!handle) return;
  if (event.type === "canvas-scroll") {
    const page = target.canvas.current?.clientHeight ?? 0;
    handle.panBy(
      -wheelPixels(event.deltaX, event.deltaMode, page),
      -wheelPixels(event.deltaY, event.deltaMode, page),
      "reader",
    );
    return;
  }
  const factor =
    event.type === "canvas-pinch"
      ? event.scale
      : wheelZoom(
          1,
          wheelPixels(
            event.deltaY,
            event.deltaMode,
            target.canvas.current?.clientHeight ?? 0,
          ),
        );
  if (!frame) {
    handle.zoomBy(factor);
    return;
  }
  const page = framePagePoint(frame, event);
  handle.zoomAt(factor, page.x, page.y);
}
