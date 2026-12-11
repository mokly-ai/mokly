import type { FrameEvent } from "../frame_adapter.js";
import type { Message } from "../probe/schema.js";

/**
 * Copy only the event's fields from a validated probe message. The adapter
 * checks pointer keys against the usage before calling this function.
 */
export function probeFrameEvent(message: Message): FrameEvent | undefined {
  switch (message.type) {
    case "hover":
    case "click": {
      const { type, key, boxes, element } = message;
      return {
        type,
        key,
        boxes,
        ...(element === undefined ? {} : { element }),
      };
    }
    case "geometry":
      return { type: "geometry" };
    case "pick-end":
      return { type: "pick-end", reason: message.reason };
    case "navigation":
      return { type: "navigation", navigation: message.navigation };
    case "external-link":
      return { type: "external-link", url: message.url };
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
