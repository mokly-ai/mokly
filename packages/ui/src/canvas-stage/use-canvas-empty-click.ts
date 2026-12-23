/**
 * The click on the empty canvas that `CanvasStage` reports through
 * `onEmptyClick`, such as to clear a selection.
 */

import { useEffect, useRef, type RefObject } from "react";

/** Whether a press on a target belongs to a control, not to the canvas. */
export function onControl(target: EventTarget | null): boolean {
  return (
    target !== null &&
    "closest" in target &&
    (target as Element).closest(
      "a, button, input, label, select, summary, textarea, [contenteditable]",
    ) !== null
  );
}

/**
 * Whether a target is on the empty canvas: on no frame, no control, and not
 * on the hand, whose press selects nothing.
 */
function onEmptyCanvas(target: EventTarget | null): boolean {
  return (
    target !== null &&
    "closest" in target &&
    !onControl(target) &&
    (target as Element).closest(
      ".mbk-canvas-frame, .mbk-canvas-pill, .mbk-canvas-hand",
    ) === null
  );
}

/**
 * Report each click on the empty canvas whose press also started there. The
 * browser can send the click of a press that started elsewhere to the
 * canvas: Safari and Firefox do so for a press on the hand that Space ended,
 * and every browser for a press on a held frame or a control that the reader
 * releases on the empty canvas. Such a click reports nothing. A click with no
 * press, such as one that a script sends, still counts. A drag swallows the
 * click of its own release in `canvas-gestures.ts`.
 */
export function useCanvasEmptyClick(
  canvas: RefObject<HTMLDivElement | null>,
  onEmptyClick: (() => void) | undefined,
): void {
  const report = useRef(onEmptyClick);
  report.current = onEmptyClick;
  useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    // Whether the last press started on the empty canvas, until its click.
    // A press that makes no click keeps its record until the next press.
    // The capture phase also sees a press whose target stops it, such as the
    // grip of the Swipe divider.
    let pressed: boolean | undefined;
    const down = (event: PointerEvent) => {
      pressed = onEmptyCanvas(event.target);
    };
    const click = (event: MouseEvent) => {
      const started = pressed ?? true;
      pressed = undefined;
      if (started && !event.defaultPrevented && onEmptyCanvas(event.target))
        report.current?.();
    };
    element.addEventListener("pointerdown", down, true);
    element.addEventListener("click", click);
    return () => {
      element.removeEventListener("pointerdown", down, true);
      element.removeEventListener("click", click);
    };
  }, [canvas]);
}
