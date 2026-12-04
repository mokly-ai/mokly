import type {
  FrameEvent,
  FrameNavigation,
  InstanceBoundary,
  InstanceBoxModel,
  Box,
} from "../frame_adapter.js";

import {
  array,
  key,
  object,
  requestId,
  shape,
  textMatch,
  unique,
  EVENTS,
  type MOUNT_CANVAS_EVENTS,
  VERSION_4_EVENTS,
  VERSION_5_EVENTS,
  type ProbeEventType,
} from "./values.js";
export type ProbeError =
  "unavailable" | "invalid-boundary" | "limit" | "missing-instance";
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
    }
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
  | {
      type: "hover";
      key: string | null;
      boxes: readonly Box[];
    }
  | {
      type: "click";
      key: string;
      boxes: readonly Box[];
    }
  | {
      type: "navigation";
      navigation: FrameNavigation;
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
    | "list"
    | "highlight"
    | "scroll-to"
    | "measure"
    | "measure-content"
    | "subscribe";
};
/** The wire version of this probe. */
export const WIRE_VERSION = 6;
/** Wire versions that the host accepts from published pages. */
export type WireVersion = 4 | 5 | typeof WIRE_VERSION;
export const subscriptionNames = (
  version: WireVersion,
): readonly ProbeEventType[] =>
  version === 4 ? VERSION_4_EVENTS : version === 5 ? VERSION_5_EVENTS : EVENTS;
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
  validHostFields(value, subscriptionNames(version));
/** The in-frame script reads only its own wire version. */
export const validCurrentHostMessage = (
  value: unknown,
  nonce?: string,
): value is HostMessage =>
  envelope(value, nonce) && validHostFields(value, EVENTS);
const validHostFields = (
  value: Record<string, unknown>,
  events: readonly ProbeEventType[],
): boolean => {
  const { type } = value;
  if (type === "hello" || type === "dispose") return shape(value, 4);
  if (!requestId(value.requestId)) return false;
  if (type === "list" || type === "measure-content") return shape(value, 5);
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
