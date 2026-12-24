/**
 * The canvas's hand, which a host holds while the reader holds Space: a
 * layer then covers the section, its frames included, with the grab cursor.
 * A press on the layer reaches the canvas, not a frame's page, so a drag
 * anywhere on the canvas pans it, and a press without movement selects
 * nothing. The hand starts only while the pointer is over the canvas and
 * the canvas holds a section. Its end also ends a press that started on it,
 * so a drag stops when Space is released, also while the button stays down.
 */

import { useCallback, useRef, useState, type RefObject } from "react";

import type { CanvasGestures } from "./canvas-gestures.js";

export interface CanvasHand {
  /** Whether the canvas draws the hand's layer. */
  held: boolean;
  /** Start the hand, and return whether the canvas holds it. */
  hold(): boolean;
  /** End the hand, and the press that started on it. */
  release(): void;
}

/**
 * The hand of a canvas that holds a section while `holds` is true, whose
 * presses `gestures` handles.
 */
export function useCanvasHand(
  canvas: RefObject<HTMLElement | null>,
  holds: boolean,
  gestures: RefObject<CanvasGestures | undefined>,
): CanvasHand {
  const [held, setHeld] = useState(false);
  const holding = useRef(holds);
  holding.current = holds;
  const hold = useCallback(() => {
    const element = canvas.current;
    // A pointer over a frame's page also hovers the frame's element.
    if (!element || !holding.current || !element.matches(":hover"))
      return false;
    setHeld(true);
    return true;
  }, [canvas]);
  const release = useCallback(() => {
    gestures.current?.endHandPress();
    setHeld(false);
  }, [gestures]);
  return { held: held && holds, hold, release };
}
