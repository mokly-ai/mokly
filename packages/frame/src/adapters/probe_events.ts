import type { EarlierCanvasKeyEvent, FrameEvent } from "../frame_adapter.js";
import {
  canonicalKeyNames,
  frameKeyStroke,
  matchesFrameKey,
  type CanonicalKeyName,
} from "../keyboard.js";
import { externalUrl } from "../navigation/external.js";
import type { ProbeMetadata } from "../probe/metadata.js";
import type { Message } from "../probe/schema.js";
import type { ProbeEventType } from "../probe/values.js";

import { knownKey } from "./frame_usage.js";

const earlierKeys: Record<
  EarlierCanvasKeyEvent["key"],
  readonly CanonicalKeyName[]
> = {
  "zoom-in": canonicalKeyNames(["+"]),
  "zoom-out": canonicalKeyNames(["-"]),
  "zoom-100": canonicalKeyNames(["Shift+0"]),
  fit: canonicalKeyNames(["Shift+1"]),
  escape: canonicalKeyNames(["Escape"]),
  search: canonicalKeyNames(["Mod+k", "/"]),
};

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
    case "layers":
      return { type: "layers" };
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
    case "canvas-key": {
      if ("code" in message) {
        const { key, code, shift, mod, repeat } = message;
        return { type: "canvas-key", key, code, shift, mod, repeat };
      }
      return { type: message.type, key: message.key };
    }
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

/**
 * What a ready cross-origin session gives its listeners for one validated
 * message: nothing unless a listener asked for that event, the
 * `invalid-message` error for a pointer key that the usage does not hold or
 * for a link to the frame's own origin, which is no external link, and
 * otherwise the message's frame event.
 */
export function deliveredFrameEvent(
  message: Message,
  session: {
    listening: boolean;
    allowed: readonly ProbeEventType[];
    canvasKeys: readonly CanonicalKeyName[];
    usage: ProbeMetadata;
    frameOrigin: string;
  },
): FrameEvent | undefined {
  if (
    !session.listening ||
    !session.allowed.some((type) => type === message.type)
  )
    return undefined;
  if (message.type === "canvas-key" && !listedKey(message, session.canvasKeys))
    return undefined;
  if (
    (message.type === "hover" || message.type === "click") &&
    message.key !== null &&
    !knownKey(session.usage, message.key)
  )
    return { type: "error", code: "invalid-message" };
  if (
    message.type === "external-link" &&
    !externalUrl(message.url, session.frameOrigin)
  )
    return { type: "error", code: "invalid-message" };
  return probeFrameEvent(message);
}

function listedKey(
  message: Extract<Message, { type: "canvas-key" }>,
  names: readonly CanonicalKeyName[],
): boolean {
  if ("code" in message) {
    const input = frameKeyStroke(message);
    return names.some((name) => matchesFrameKey(name, input));
  }
  return earlierKeys[message.key].some((name) => names.includes(name));
}
