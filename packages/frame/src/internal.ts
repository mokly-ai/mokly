import { FrameError } from "./adapters/frame_error.js";
import { pageDocument, propertyOf } from "./dom_methods.js";
import type { Box, FrameEvent } from "./frame_adapter.js";
import { normalizeCanvasKeys } from "./keyboard.js";
import { contentBox } from "./probe/content_box.js";
import { unavailableMetadata } from "./probe/metadata.js";
import { probeRuntime } from "./probe/runtime.js";
import type {
  ProbeEnvironment,
  ProbeRuntimeEvent,
} from "./probe/runtime_types.js";
import { CANVAS_EVENTS } from "./probe/values.js";

export { FrameError };
export {
  cancelFrameMount,
  watchSameOriginRemount,
} from "./adapters/frame_mount.js";
export { loadsFirstPage } from "./adapters/frame_navigation.js";
export { temporaryPostMessageAdapter } from "./adapters/temporary_post_message_adapter.js";
export {
  registerFrameSession,
  releaseFrameSession,
} from "./adapters/frame_session.js";
export { frameUsage } from "./adapters/frame_usage.js";
export { intersectRectangles } from "./adapters/geometry.js";
export type { CoordinateRect } from "./adapters/geometry.js";
export {
  localFramePath,
  temporaryPreviewAdapter,
} from "./adapters/same_origin_adapter.js";
export type { LinkActivation } from "./navigation/activation.js";
export type { EarlierCanvasKeyEvent } from "./frame_adapter.js";
export {
  frameKeyStroke,
  inTextField,
  isActivationKeyName,
  isShiftedDigitKey,
  matchesShellKey,
  ownsActivationKey,
  shellKeyCollisionName,
} from "./keyboard.js";
export { propertyOf } from "./dom_methods.js";
export { clipNode } from "./probe/clipping.js";

export type CanvasInputEvent = Extract<
  FrameEvent,
  { type: (typeof CANVAS_EVENTS)[number] }
>;

/** The forwarding of one document's canvas input. */
export interface CanvasInputForwarding {
  /** Stop forwarding, and remove every listener. */
  dispose(): void;
  /**
   * Choose whether the plain wheel goes to the canvas as `canvas-scroll`, in
   * place of the document's own scroll.
   */
  scroll(forward: boolean): void;
  /** Replace the key names that the document forwards. */
  keys(names: readonly string[]): void;
}

const isCanvasEvent = (event: ProbeRuntimeEvent): event is CanvasInputEvent =>
  CANVAS_EVENTS.some((name) => name === event.type);

/**
 * Forward canvas input from a same-origin document without an adapter. The
 * plain wheel keeps the document's own scroll until `scroll` asks for it.
 */
export function listenForCanvasInput(
  doc: Document,
  listener: (event: CanvasInputEvent) => void,
  environment: ProbeEnvironment = window,
): CanvasInputForwarding {
  const win = propertyOf(doc, "defaultView");
  if (!win) return { dispose: () => {}, scroll: () => {}, keys: () => {} };
  const runtime = probeRuntime(
    win,
    unavailableMetadata("unavailable"),
    environment,
    () => undefined,
    (event) => {
      if (isCanvasEvent(event)) listener(event);
    },
  );
  const subscribe = (forward: boolean) =>
    runtime.__subscribe(
      CANVAS_EVENTS.filter((type) => forward || type !== "canvas-scroll"),
    );
  subscribe(false);
  return {
    dispose: runtime.__dispose,
    scroll: subscribe,
    keys: (names) => runtime.__canvasKeys(normalizeCanvasKeys(names)),
  };
}

export function measureContentBox(doc: Document): Box | null {
  try {
    return contentBox(pageDocument(doc));
  } catch (error) {
    if (error === "limit") throw new FrameError("limit");
    throw error;
  }
}
