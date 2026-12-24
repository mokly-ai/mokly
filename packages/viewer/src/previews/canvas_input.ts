/**
 * The canvas input of a frame without an adapter, such as a previous
 * version's frame: the document that the frame presents forwards the
 * reader's zoom gestures, canvas keys, presses and focus from inside it, and
 * its plain wheel while the frame is not active. A document
 * that the frame replaces stops forwarding, and its replacement starts.
 */

import {
  listenForCanvasInput,
  type CanvasInputEvent,
  type CanvasInputForwarding,
} from "@mokly/frame/internal";

import {
  browserFrameScheduler,
  followPresentedDocument,
  presentedDocument,
  type FrameScheduler,
} from "./presented_document.js";

/** The forwarding of the canvas input of each document that a frame presents. */
export interface FrameCanvasInput {
  /** Stop forwarding. */
  dispose(): void;
  /**
   * Choose whether each document forwards its plain wheel as
   * `canvas-scroll`, in place of its own scroll, a replacement included.
   */
  scroll(forward: boolean): void;
  /** Choose the keys that each document forwards. */
  keys(names: readonly string[]): void;
}

/**
 * Forward the canvas input of each document that `frame` presents. Each
 * keeps its own scroll until `scroll` asks for the plain wheel.
 */
export function forwardCanvasInput(
  frame: HTMLIFrameElement,
  listener: (event: CanvasInputEvent) => void,
  scheduler: FrameScheduler = browserFrameScheduler,
): FrameCanvasInput {
  let current: Document | undefined;
  let forwarding: CanvasInputForwarding | undefined;
  let forward = false;
  let names: readonly string[] | undefined;
  const follow = followPresentedDocument(frame, scheduler, () => {
    const doc = presentedDocument(frame);
    if (doc === current) return;
    forwarding?.dispose();
    current = doc;
    forwarding = doc ? listenForCanvasInput(doc, listener) : undefined;
    forwarding?.scroll(forward);
    if (names) forwarding?.keys(names);
  });
  return {
    dispose() {
      follow();
      forwarding?.dispose();
    },
    scroll(next) {
      forward = next;
      forwarding?.scroll(next);
    },
    keys(next) {
      names = next;
      forwarding?.keys(next);
    },
  };
}
