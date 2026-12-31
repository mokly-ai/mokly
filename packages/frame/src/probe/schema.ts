import type {
  FrameEvent,
  FrameNavigation,
  ElementBoundary,
  InstanceBoundary,
  InstanceBoxModel,
  Box,
} from "../frame_adapter.js";
import { validCanvasKeyList } from "../keyboard.js";

import {
  ADDED_EVENTS,
  array,
  coordinate,
  EVENTS,
  key,
  object,
  requestId,
  sessionId,
  shape,
  textMatch,
  unique,
  type MOUNT_CANVAS_EVENTS,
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
  | { type: "list-layers" }
  | { type: "list-elements"; elements: readonly number[] }
  | { type: "measure-element" | "scroll-to-element"; element: number }
  | { type: "pick-elements"; active: boolean };
export type InspectRequest = { type: "inspect"; on: boolean };
export type CanvasKeysRequest = {
  type: "canvas-keys";
  keys: readonly string[];
};
export type LiveStartRequest = { type: "live-start" };
export type LiveState = Extract<FrameEvent, { type: "live" }>["state"];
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
      type: "scroll-by";
      deltaY: number;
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
  | ((
      ElementRequest | InspectRequest | CanvasKeysRequest | LiveStartRequest
    ) & {
      requestId: number;
    })
  | { type: "live-state"; state: LiveState }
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
  | Extract<FrameEvent, { type: (typeof MOUNT_CANVAS_EVENTS)[number] }>
  | {
      type: "error";
      requestId: number | null;
      code: ProbeError;
    };
export type HostMessage = Message & {
  type:
    | "hello"
    | "dispose"
    | "scroll-by"
    | "list"
    | "highlight"
    | "scroll-to"
    | "measure"
    | "measure-content"
    | "subscribe"
    | LiveStartRequest["type"]
    | CanvasKeysRequest["type"]
    | InspectRequest["type"]
    | ElementRequest["type"];
};
/** The current and earlier wire versions supported in a mounted session. */
export type WireVersion = 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;
/** The wire version of this probe. */
export const WIRE_VERSION = 11;
/** Every version of a viewer that this probe answers. */
export const ANSWERED_WIRE_VERSIONS = [WIRE_VERSION, 10, 9, 8] as const;
/** The event names that a `subscribe` of wire `version` may hold. */
export function subscriptionNames(
  version: WireVersion,
): readonly ProbeEventType[] {
  if (version === WIRE_VERSION) return EVENTS;
  const newer: readonly ProbeEventType[] = ADDED_EVENTS.flatMap(
    ([since, names]) => (since > version ? names : []),
  );
  return EVENTS.filter((type) => !newer.includes(type));
}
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
): value is HostMessage =>
  envelope(value, nonce, version) &&
  validHostFields(value, version, subscriptionNames(version));
/** The wire versions that the in-frame script reads share one event list. */
export const validProbeHostMessage = (
  value: unknown,
  nonce: string | undefined,
  version: WireVersion,
): value is HostMessage =>
  envelope(value, nonce, version) && validHostFields(value, version, EVENTS);
const validHostFields = (
  value: Record<string, unknown>,
  version: WireVersion,
  events: readonly ProbeEventType[],
): boolean => {
  const { type } = value;
  if (type === "hello" || type === "dispose") return shape(value, 4);
  if (version >= 9 && type === "scroll-by")
    return shape(value, 5) && coordinate(value.deltaY, -1000000);
  if (!requestId(value.requestId)) return false;
  if (
    type === "list" ||
    type === "measure-content" ||
    (version >= 7 && type === "list-layers") ||
    (version >= 11 && type === "live-start")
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
  if (!shape(value, 6)) return false;
  if (type === "scroll-to" || type === "measure") return key(value.key);
  if (type === "canvas-keys") return validCanvasKeyList(value.keys, version);
  if (version >= 7) {
    if (type === "list-elements")
      return uniqueList(value.elements, 1024, sessionId);
    if (type === "measure-element" || type === "scroll-to-element")
      return sessionId(value.element);
    if (type === "pick-elements") return typeof value.active === "boolean";
  }
  if (version >= 6 && type === "inspect") return typeof value.on === "boolean";
  return (
    type === "subscribe" &&
    uniqueList(value.events, events.length, (event) =>
      events.includes(event as ProbeEventType),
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
