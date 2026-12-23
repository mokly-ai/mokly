/**
 * The wheel shield of a canvas. A browser that runs a frame's document in its
 * own process, such as Chromium for a catalogue on another site, sends every
 * event of a trackpad swipe to the document under the pointer at the swipe's
 * start. When the canvas moves that frame out from under the pointer, the
 * rest of the swipe, its momentum too, goes nowhere, and the canvas stops.
 * While the shield is up, the documents of the frames whose wheel pans the
 * canvas take no pointer input, so a new swipe over them starts on the
 * canvas and moves it to its end. The shield goes up at each wheel or pinch
 * that moves the canvas, and comes down at the first move of the pointer
 * with no button down, or at the release of a press, so the frames take
 * hover and clicks again as soon as the reader points at them.
 */

import { useCallback, useEffect, useMemo, useRef, type RefObject } from "react";

import type { CanvasSectionFrame } from "../canvas-section/canvas-section.js";

import type { CanvasStageHandle } from "./canvas-view-command.js";

/** The mark on the canvas while the shield is up, which the stylesheet reads. */
const SHIELD = "data-canvas-wheeling";

/** The shield of one canvas element. */
interface WheelShield {
  /** Remove the listeners and lower the shield. */
  dispose(): void;
  /** Raise the shield, after a wheel or a pinch moves the canvas. */
  raise(): void;
}

/** Bind the wheel shield of one canvas element. */
function bindWheelShield(canvas: HTMLElement): WheelShield {
  const view = canvas.ownerDocument.defaultView;
  let raised = false;
  const lower = () => {
    if (!raised) return;
    raised = false;
    canvas.removeAttribute(SHIELD);
    view?.removeEventListener("pointermove", move, true);
    view?.removeEventListener("pointerup", lower, true);
    view?.removeEventListener("pointercancel", lower, true);
  };
  // A move that the browser makes up after the page moves under a still
  // pointer, to update hover, has no movement and keeps the shield. A move
  // with a button down keeps it until the release, so the press ends where
  // it started.
  const move = (event: PointerEvent) => {
    if (event.buttons === 0 && (event.movementX || event.movementY)) lower();
  };
  return {
    dispose: lower,
    raise: () => {
      if (raised) return;
      raised = true;
      canvas.setAttribute(SHIELD, "");
      view?.addEventListener("pointermove", move, true);
      view?.addEventListener("pointerup", lower, true);
      view?.addEventListener("pointercancel", lower, true);
    },
  };
}

/**
 * Whether a press lands on the box of a frame that the shield keeps from
 * input, which `CanvasFrame` marks while its wheel pans the canvas.
 */
export function onShieldedFrame(target: EventTarget | null): boolean {
  return (
    target !== null &&
    "closest" in target &&
    (target as Element).closest(
      `.mbk-canvas[${SHIELD}] .mbk-canvas-frame[data-wheel-pans] .mbk-canvas-frame-clip`,
    ) !== null
  );
}

/**
 * The shield of the canvas in `canvas`, with `handle` wrapped so that a
 * reader's move through it raises the shield too, as the move of a frame's
 * wheel or pinch that a host forwards. A host's own move does not.
 */
export function useWheelShield<Frame extends CanvasSectionFrame>(
  canvas: RefObject<HTMLElement | null>,
  handle: CanvasStageHandle<Frame>,
): { handle: CanvasStageHandle<Frame>; raise: () => void } {
  const shield = useRef<WheelShield>(undefined);
  useEffect(() => {
    if (!canvas.current) return;
    const bound = bindWheelShield(canvas.current);
    shield.current = bound;
    return () => {
      bound.dispose();
      shield.current = undefined;
    };
  }, [canvas]);
  const raise = useCallback(() => shield.current?.raise(), []);
  const shielded = useMemo(
    (): CanvasStageHandle<Frame> => ({
      ...handle,
      panBy: (dx, dy, by) => {
        if (by !== "host") raise();
        handle.panBy(dx, dy, by);
      },
      zoomAt: (factor, clientX, clientY) => {
        raise();
        handle.zoomAt(factor, clientX, clientY);
      },
      zoomBy: (factor) => {
        raise();
        handle.zoomBy(factor);
      },
    }),
    [handle, raise],
  );
  return { handle: shielded, raise };
}
