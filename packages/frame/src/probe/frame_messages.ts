/**
 * The validator of the messages that the frame sends to the host, under the
 * wire version that the session speaks.
 */

import type { ElementBoundary, InstanceBoundary } from "../frame_adapter.js";
import { webUrl } from "../navigation/external.js";

import {
  envelope,
  validHostMessage,
  WIRE_VERSION,
  type Message,
  type WireVersion,
} from "./schema.js";
import {
  array,
  boxes,
  coordinate,
  elementNumber,
  key,
  navigation,
  object,
  rangeId,
  requestId,
  shape,
  type JsonObject,
} from "./values.js";

const validElementBoundaries = (value: unknown): value is ElementBoundary[] => {
  if (!array(value, 1024)) return false;
  let previous = -1;
  let total = 0;
  return value.every((item) => {
    if (
      !object(item) ||
      !shape(item, 2) ||
      !elementNumber(item.element) ||
      item.element <= previous ||
      !boxes(item.boxes)
    )
      return false;
    previous = item.element;
    total += item.boxes.length;
    return total <= 8192;
  });
};
const validBoundaries = (value: unknown): value is InstanceBoundary[] => {
  if (!array(value, 1024)) return false;
  let previous = "",
    count = 0,
    total = 0;
  const ids = new Set<string>();
  return value.every((item) => {
    if (
      !object(item) ||
      !shape(item, 2) ||
      !key(item.key) ||
      item.key <= previous ||
      !array(item.ranges, 4096)
    )
      return false;
    previous = item.key;
    return item.ranges.every((range) => {
      if (
        !object(range) ||
        !shape(range, 2) ||
        !rangeId(range.id) ||
        ids.has(range.id) ||
        !boxes(range.boxes)
      )
        return false;
      ids.add(range.id);
      count++;
      total += range.boxes.length;
      return count <= 4096 && total <= 8192;
    });
  });
};
const validSides = (value: unknown): boolean =>
  object(value) &&
  shape(value, 4) &&
  ["top", "right", "bottom", "left"].every((side) => {
    const number = value[side];
    return typeof number === "number" && number >= 0 && number <= 1000000;
  });
const validBoxModel = (value: unknown): boolean =>
  value === null ||
  (object(value) &&
    shape(value, 3) &&
    boxes([value.box]) &&
    validSides(value.border) &&
    validSides(value.padding));
const messageFields = (
  value: JsonObject,
  count: number,
  request = false,
): boolean =>
  shape(value, 4 + count + +request) &&
  (!request || requestId(value.requestId));
const listFields = (value: JsonObject, version: WireVersion): boolean => {
  const more = Object.hasOwn(value, "more");
  return (
    messageFields(value, more ? 2 : 1, true) &&
    (!more ||
      (version === 6 &&
        value.more === true &&
        Array.isArray(value.boundaries) &&
        value.boundaries.length > 0))
  );
};
const deltaMode = (value: unknown): boolean =>
  value === 0 || value === 1 || value === 2;
export const validFrameMessage = (
  value: unknown,
  nonce?: string,
  version: WireVersion = WIRE_VERSION,
): value is Message => {
  if (!envelope(value, nonce, version)) return false;
  switch (value.type) {
    case "ready":
    case "geometry":
    case "canvas-blur":
      return messageFields(value, 0);
    case "ack":
      return messageFields(value, 0, true);
    case "boundaries":
      return listFields(value, version) && validBoundaries(value.boundaries);
    case "element-boundaries":
      return (
        version === 6 &&
        listFields(value, version) &&
        validElementBoundaries(value.boundaries)
      );
    case "box-model":
      return messageFields(value, 1, true) && validBoxModel(value.boxModel);
    case "content-box":
      return (
        messageFields(value, 1, true) &&
        (value.contentBox === null || boxes([value.contentBox]))
      );
    case "hover":
    case "click": {
      const hasElement = version === 6 && Object.hasOwn(value, "element");
      return (
        messageFields(value, hasElement ? 3 : 2) &&
        (!hasElement || elementNumber(value.element)) &&
        boxes(value.boxes) &&
        (key(value.key) ||
          ((value.type === "hover" || hasElement) &&
            value.key === null &&
            value.boxes.length === 0))
      );
    }
    case "navigation":
      return messageFields(value, 1) && navigation(value.navigation);
    case "pick-end":
      return messageFields(value, 1) && value.reason === "escape";
    case "canvas-wheel":
      return (
        messageFields(value, 4) &&
        coordinate(value.deltaY, -1000000) &&
        deltaMode(value.deltaMode) &&
        coordinate(value.x, -1000000) &&
        coordinate(value.y, -1000000)
      );
    case "canvas-pinch":
      return (
        messageFields(value, 3) &&
        coordinate(value.scale, 0) &&
        value.scale > 0 &&
        coordinate(value.x, -1000000) &&
        coordinate(value.y, -1000000)
      );
    case "canvas-key":
      return (
        messageFields(value, 1) &&
        (value.key === "zoom-in" ||
          value.key === "zoom-out" ||
          value.key === "zoom-100" ||
          value.key === "fit" ||
          value.key === "escape" ||
          value.key === "search")
      );
    case "canvas-focus":
      return messageFields(value, 1) && typeof value.visible === "boolean";
    case "canvas-scroll":
      return (
        version >= 5 &&
        messageFields(value, 3) &&
        coordinate(value.deltaX, -1000000) &&
        coordinate(value.deltaY, -1000000) &&
        deltaMode(value.deltaMode)
      );
    case "canvas-press":
      return version >= 5 && messageFields(value, 0);
    case "canvas-pointer":
      return (
        version >= 6 &&
        messageFields(value, 4) &&
        coordinate(value.scrollX, -1000000) &&
        coordinate(value.scrollY, -1000000) &&
        ((value.x === null && value.y === null) ||
          (coordinate(value.x, -1000000) && coordinate(value.y, -1000000)))
      );
    case "external-link":
      return version >= 6 && messageFields(value, 1) && webUrl(value.url);
    case "error":
      return (
        messageFields(value, 2) &&
        (value.requestId === null || requestId(value.requestId)) &&
        [
          "unavailable",
          "invalid-boundary",
          "limit",
          "missing-instance",
        ].includes(value.code as string)
      );
    default:
      return false;
  }
};
export const validMessage = (
  value: unknown,
  nonce?: string,
  version: WireVersion = WIRE_VERSION,
): value is Message =>
  validHostMessage(value, nonce, version) ||
  validFrameMessage(value, nonce, version);
