import type { FrameEvent, FrameNavigation } from "../frame_adapter.js";

import type { CanvasPointerState } from "./canvas_pointer.js";
import type { elementInspection } from "./elements.js";
import type { inspectionError } from "./inspection.js";

/** Use the host realm for callbacks when the frame disables scripts. */
export type ProbeEnvironment = Pick<
  Window & typeof globalThis,
  | "ResizeObserver"
  | "MutationObserver"
  | "AbortController"
  | "requestAnimationFrame"
  | "cancelAnimationFrame"
>;
export type ProbeNavigation = (
  event: MouseEvent,
) => FrameNavigation | undefined;
export type ProbeRuntimeEvent =
  | Exclude<FrameEvent, { type: "error" | "live" }>
  | { type: "error"; code: ReturnType<typeof inspectionError> };
/** Receives events synchronously and must not throw. */
export type ProbeRuntimeCallback = (event: ProbeRuntimeEvent) => void;
export type ProbeSubscription = Exclude<ProbeRuntimeEvent["type"], "error">;
export interface ProbeRuntimeOptions {
  elements?: ReturnType<typeof elementInspection>;
  /** Start with a `layers` event, as the runtime of a mount's later document. */
  layersChanged?: boolean;
  onDispose?: () => void;
  /** Keeps the pointer across the runtimes of one mounted document. */
  pointerState?: CanvasPointerState;
  /** Keep the fixed key reports for a session before version 10. */
  earlierCanvasKeys?: boolean;
}
