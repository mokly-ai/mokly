import type { FrameEvent } from "../frame_adapter.js";
import type { Message } from "../probe/schema.js";

/**
 * The frame event of a validated probe event message that needs no
 * instance usage, with only its own fields. Hover and click, whose keys the
 * adapter checks against the usage, and the other messages give `undefined`.
 */
export function probeFrameEvent(message: Message): FrameEvent | undefined {
  switch (message.type) {
    case "geometry":
      return { type: "geometry" };
    case "pick-end":
      return { type: "pick-end", reason: message.reason };
    case "navigation":
      return { type: "navigation", navigation: message.navigation };
    case "canvas-wheel":
      return {
        type: message.type,
        deltaY: message.deltaY,
        deltaMode: message.deltaMode,
        x: message.x,
        y: message.y,
      };
    case "canvas-pinch":
      return {
        type: message.type,
        scale: message.scale,
        x: message.x,
        y: message.y,
      };
    case "canvas-key":
      return { type: message.type, key: message.key };
    case "canvas-focus":
      return { type: message.type, visible: message.visible };
    case "canvas-scroll":
      return {
        type: message.type,
        deltaX: message.deltaX,
        deltaY: message.deltaY,
        deltaMode: message.deltaMode,
      };
    case "canvas-pointer":
      return {
        type: message.type,
        x: message.x,
        y: message.y,
        scrollX: message.scrollX,
        scrollY: message.scrollY,
      };
    case "canvas-blur":
    case "canvas-press":
      return { type: message.type };
    default:
      return undefined;
  }
}
