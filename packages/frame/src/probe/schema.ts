import { MAX_ELEMENT_COUNT } from "@mokly/model";

import type {
  FrameEvent,
  FrameNavigation,
  ElementBoundary,
  ElementCheck,
  InstanceBoundary,
  InstanceBoxModel,
  Box,
} from "../frame_adapter.js";

import {
  array,
  boundedInteger,
  elementId,
  key,
  object,
  requestId,
  shape,
  textMatch,
  unique,
  type CANVAS_EVENTS,
  EVENTS,
  type ProbeEventType,
} from "./values.js";
export type ProbeError =
  "unavailable" | "invalid-boundary" | "limit" | "missing-instance";
/** One element layer on the wire of version 7, in the field order of the wire. */
export type WireLayer = [
  element: number,
  tag: string,
  namespace: 0 | 1 | 2 | 3,
  parent: number | null,
  region: string | null,
  id: string | null,
  className: string | null,
  text: number,
];
/** The place of a region that holds no layer. */
export type WirePlace = [
  region: string,
  parent: number | null,
  position: number,
];
// A type, not an interface, so that a message with it narrows from a record.
export type WireLayers = {
  layers: readonly WireLayer[];
  places: readonly WirePlace[];
};
export type ElementRequest =
  | ({ type: "check-elements" } & ElementCheck)
  | { type: "list-layers" }
  | { type: "list-elements"; elements: readonly number[] }
  | { type: "measure-element" | "scroll-to-element"; element: number }
  | { type: "pick-elements"; active: boolean };
export type InspectRequest = { type: "inspect"; on: boolean };
export type MessageBody =
  | {
      type: "hello";
    }
  | {
      type: "ready";
    }
  | {
      type: "geometry";
    }
  | {
      type: "layers";
    }
  | {
      type: "dispose";
    }
  | {
      type: "list" | "measure-content" | "ack";
      requestId: number;
    }
  | {
      type: "boundaries";
      requestId: number;
      boundaries: readonly InstanceBoundary[];
      more?: true;
    }
  | ((ElementRequest | InspectRequest) & { requestId: number })
  | {
      type: "element-boundaries";
      requestId: number;
      boundaries: readonly ElementBoundary[];
      more?: true;
    }
  | ({
      type: "element-layers";
      requestId: number;
      more?: true;
    } & WireLayers)
  | {
      type: "highlight";
      requestId: number;
      keys: readonly string[];
      mode: "off" | "highlight" | "pick";
    }
  | {
      type: "scroll-to" | "measure";
      requestId: number;
      key: string;
    }
  | {
      type: "box-model";
      requestId: number;
      boxModel: InstanceBoxModel | null;
    }
  | {
      type: "content-box";
      requestId: number;
      contentBox: Box | null;
    }
  | {
      type: "subscribe";
      requestId: number;
      events: readonly ProbeEventType[];
    }
  | Extract<FrameEvent, { type: "hover" | "click" }>
  | {
      type: "navigation";
      navigation: FrameNavigation;
    }
  | {
      type: "external-link";
      url: string;
    }
  | {
      type: "pick-end";
      reason: "escape";
    }
  | Extract<FrameEvent, { type: (typeof CANVAS_EVENTS)[number] }>
  | {
      type: "error";
      requestId: number | null;
      code: ProbeError;
    };
export type HostMessage = Message & {
  type:
    | "hello"
    | "dispose"
    | "list"
    | "highlight"
    | "scroll-to"
    | "measure"
    | "measure-content"
    | "subscribe"
    | InspectRequest["type"]
    | ElementRequest["type"];
};
/** The current and earlier wire versions supported in a mounted session. */
export type WireVersion = 4 | 5 | 6 | 7;
/** The wire version of this probe. */
export const WIRE_VERSION = 7;
export type Message = MessageBody & {
  channel: "mokly-frame-probe";
  version: WireVersion;
  nonce: string;
};
export const envelope = (
  value: unknown,
  nonce?: string,
  version: WireVersion = WIRE_VERSION,
): value is Record<string, unknown> =>
  object(value) &&
  value.channel === "mokly-frame-probe" &&
  value.version === version &&
  textMatch(value.nonce, /^[a-f\d]{32}$/, 32) &&
  (nonce === undefined || value.nonce === nonce);
export const validHostMessage = (
  value: unknown,
  nonce?: string,
  version: WireVersion = WIRE_VERSION,
): value is HostMessage => {
  if (!envelope(value, nonce, version)) return false;
  const { type } = value;
  if (type === "hello" || type === "dispose") return shape(value, 4);
  if (!requestId(value.requestId)) return false;
  if (
    type === "list" ||
    type === "measure-content" ||
    (version === 7 && type === "list-layers")
  )
    return shape(value, 5);
  if (type === "highlight")
    return (
      shape(value, 7) &&
      uniqueList(value.keys, 1024, key) &&
      (value.mode === "off"
        ? !value.keys.length
        : value.mode === "highlight" || value.mode === "pick")
    );
  // The map converter keeps the element check in version 7.
  if (version === 7 && type === "check-elements")
    return (
      shape(value, 7) &&
      boundedInteger(value.count, MAX_ELEMENT_COUNT) &&
      boundedInteger(value.tagChecksum, 0xffffffff)
    );
  if (!shape(value, 6)) return false;
  if (type === "scroll-to" || type === "measure") return key(value.key);
  if (version === 7) {
    if (type === "list-elements")
      return uniqueList(value.elements, 1024, elementId);
    if (type === "measure-element" || type === "scroll-to-element")
      return elementId(value.element);
    if (type === "pick-elements") return typeof value.active === "boolean";
  }
  if (version >= 6 && type === "inspect") return typeof value.on === "boolean";
  return (
    type === "subscribe" &&
    uniqueList(value.events, EVENTS.length, (event) =>
      EVENTS.includes(event as ProbeEventType),
    )
  );
};
const uniqueList = (
  items: unknown,
  max: number,
  check: (item: unknown) => boolean,
): items is unknown[] =>
  array(items, max) && items.every(check) && unique(items);
export const encodeMessage = (
  nonce: string,
  body: MessageBody,
  version: WireVersion = WIRE_VERSION,
): string =>
  JSON.stringify({
    channel: "mokly-frame-probe",
    version,
    nonce,
    ...body,
  });
