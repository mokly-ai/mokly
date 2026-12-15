import { isEntryPath } from "@mokly/model";

import type {
  Box,
  FrameNavigation,
  NavigationTarget,
} from "../frame_adapter.js";

/** Small, shared validators; no DOM or server dependency enters the wire schema. */

/**
 * The message limit in UTF-8 bytes. The element layers of version 7 carry
 * strings of the page, so every sender and `boundedJson` measure a message in
 * UTF-8 bytes, not in characters.
 */
export const BYTE_LIMIT = 262144;
/** The most element layers of one list. */
export const MAX_LAYERS = 1_000_000;
const KEY = /^[a-f\d]{64}$/;
const RANGE = /^r-\d+$/;
const VERSION_5_EVENTS = ["canvas-scroll", "canvas-press"] as const;
const VERSION_6_EVENTS = ["external-link"] as const;
const VERSION_7_EVENTS = ["layers"] as const;
const VERSION_8_EVENTS = ["canvas-pointer"] as const;
export const DEFAULT_EVENTS = [
  "hover",
  "click",
  "navigation",
  ...VERSION_6_EVENTS,
  "pick-end",
  "geometry",
  ...VERSION_7_EVENTS,
] as const;
/** Canvas input used also by comparison and removed preview documents. */
export const CANVAS_EVENTS = [
  "canvas-wheel",
  "canvas-pinch",
  "canvas-key",
  "canvas-focus",
  "canvas-blur",
  ...VERSION_5_EVENTS,
] as const;
/** Canvas input of a mounted frame: also the pointer of live presence. */
export const MOUNT_CANVAS_EVENTS = [
  ...CANVAS_EVENTS,
  ...VERSION_8_EVENTS,
] as const;
/** Every event name of the current wire version. */
export const EVENTS = [...DEFAULT_EVENTS, ...MOUNT_CANVAS_EVENTS] as const;
/** The event names that each wire version adds to the version before it. */
export const ADDED_EVENTS = [
  [5, VERSION_5_EVENTS],
  [6, VERSION_6_EVENTS],
  [7, VERSION_7_EVENTS],
  [8, VERSION_8_EVENTS],
] as const;
export type ProbeEventType = (typeof EVENTS)[number];
export type JsonObject = Record<string, unknown>;
export const object = (value: unknown): value is JsonObject =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.getPrototypeOf(value) === Object.prototype;
/** Known fields are validated individually; an exact count rejects every extra. */
export const shape = (value: JsonObject, count: number): boolean =>
  Object.keys(value).length === count;
export const textMatch = (
  value: unknown,
  pattern: RegExp,
  max: number,
): value is string =>
  typeof value === "string" && value.length <= max && pattern.test(value);
export const key = (value: unknown): value is string =>
  textMatch(value, KEY, 64);
export const rangeId = (value: unknown): value is string =>
  textMatch(value, RANGE, 16);
export const requestId = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
export const boundedInteger = (value: unknown, max: number): value is number =>
  typeof value === "number" &&
  Number.isInteger(value) &&
  value >= 0 &&
  value <= max;
/**
 * A session id, which names an element in a version 7 layer list, request,
 * reply, or pointer event: an integer from 1 to 9,007,199,254,740,991.
 */
export const sessionId = (value: unknown): value is number =>
  boundedInteger(value, Number.MAX_SAFE_INTEGER) && value > 0;
export const array = (value: unknown, max: number): value is unknown[] =>
  Array.isArray(value) && value.length <= max;
export const unique = (value: readonly unknown[]): boolean =>
  new Set(value).size === value.length;
export const coordinate = (value: unknown, minimum: number): value is number =>
  typeof value === "number" && value >= minimum && value <= 1000000;
export const boxes = (value: unknown): value is Box[] => {
  return (
    array(value, 64) &&
    value.every(
      (box) =>
        object(box) &&
        shape(box, 4) &&
        coordinate(box.x, -1000000) &&
        coordinate(box.y, -1000000) &&
        coordinate(box.width, 0) &&
        coordinate(box.height, 0),
    )
  );
};
const target = (value: unknown): value is NavigationTarget =>
  object(value) &&
  (value.kind === "named"
    ? shape(value, 2) && textMatch(value.name, /^[A-Za-z\d][\w.:-]*$/, 256)
    : shape(value, 1) &&
      ["self", "top", "parent", "blank"].includes(value.kind as string));
export const identity = (value: JsonObject): boolean =>
  isEntryPath(value.screenPath) &&
  value.screenPath.length <= 256 &&
  (!Object.hasOwn(value, "fragment") ||
    textMatch(value.fragment, /^[A-Za-z][\w:.-]*$/, 256)) &&
  target(value.target);
export const navigation = (value: unknown): value is FrameNavigation =>
  object(value) &&
  shape(value, 3 + Number(Object.hasOwn(value, "fragment"))) &&
  identity(value) &&
  ["primary", "modified", "middle"].includes(value.activation as string);
const encoder = new TextEncoder();
export const utf8Length = (text: string): number => encoder.encode(text).length;
export const boundedJson = (value: unknown): unknown => {
  if (
    typeof value !== "string" ||
    value.length > BYTE_LIMIT ||
    utf8Length(value) > BYTE_LIMIT
  )
    return;
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return;
  }
};
export const origin = (value: unknown): value is string => {
  if (!textMatch(value, /^https?:/, 2048)) return false;
  try {
    return new URL(value).origin === value;
  } catch {
    return false;
  }
};
/**
 * A host origin of any scheme with an authority, such as an application's own
 * scheme. The form excludes `"null"`, `file://`, a path and the wildcard
 * targets. Exact comparison with a browser origin rejects the rest.
 */
export const hostOrigin = (value: unknown): value is string =>
  textMatch(value, /^[a-z][a-z\d+.-]*:\/\/[^\s/?#@\\]+$/, 2048);
