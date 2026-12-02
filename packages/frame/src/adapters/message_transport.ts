import type { FrameErrorCode } from "../frame_adapter.js";
import { validMessage } from "../probe/frame_messages.js";
import {
  encodeMessage,
  envelope,
  WIRE_VERSION,
  type ElementRequest,
  type Message,
  type MessageBody,
  type WireVersion,
} from "../probe/schema.js";
import {
  boundedJson,
  BYTE_LIMIT,
  type ProbeEventType,
} from "../probe/values.js";

import { FrameError } from "./frame_error.js";

interface Pending {
  expected:
    "ack" | "boundaries" | "box-model" | "content-box" | "element-boundaries";
  acceptErrorReply: boolean;
  resolve(message: Message): void;
  reject(error: FrameError): void;
  timer: number;
}
type Request =
  | ElementRequest
  | { type: "list" | "measure-content" }
  | {
      type: "highlight";
      keys: readonly string[];
      mode: "off" | "highlight" | "pick";
    }
  | { type: "scroll-to" | "measure"; key: string }
  | {
      type: "subscribe";
      events: readonly ProbeEventType[];
    };
const replies: Partial<Record<Request["type"], Pending["expected"]>> = {
  list: "boundaries",
  measure: "box-model",
  "measure-content": "content-box",
  "list-elements": "element-boundaries",
  "measure-element": "box-model",
};

/** Bounded request/reply state, independent of the DOM and probe implementation. */
export function messageTransport(
  win: Window,
  nonce: string,
  post: (json: string) => void,
  timeout: () => void,
) {
  const pending = new Map<number, Pending>();
  let next = 0;
  let disposed = false;
  let version: WireVersion = WIRE_VERSION;
  const send = (body: MessageBody) => {
    if (disposed) throw new FrameError("disposed");
    const json = encodeMessage(nonce, body, version);
    if (new TextEncoder().encode(json).length > BYTE_LIMIT)
      throw new FrameError("limit");
    if (!validMessage(boundedJson(json), nonce, version))
      throw new FrameError("invalid-message");
    post(json);
  };
  const settle = (id: number, message?: Message, code?: FrameErrorCode) => {
    const item = pending.get(id);
    if (!item) return;
    pending.delete(id);
    win.clearTimeout(item.timer);
    if (code) item.reject(new FrameError(code));
    else item.resolve(message!);
  };
  return {
    /** The wire version that the session speaks. */
    get version(): WireVersion {
      return version;
    },
    /** Speak an earlier wire version, whose probe answered the handshake. */
    useVersion(earlier: WireVersion) {
      version = earlier;
    },
    send,
    request(
      body: Request,
      { acceptErrorReply = false } = {},
    ): Promise<Message> {
      if (disposed) return Promise.reject(new FrameError("disposed"));
      if (pending.size >= 16 || next === Number.MAX_SAFE_INTEGER)
        return Promise.reject(new FrameError("limit"));
      const requestId = ++next;
      return new Promise((resolve, reject) => {
        pending.set(requestId, {
          resolve,
          reject,
          expected: replies[body.type] ?? "ack",
          acceptErrorReply,
          timer: win.setTimeout(() => {
            settle(requestId, undefined, "timeout");
            timeout();
          }, 5000),
        });
        try {
          send({ ...body, requestId });
        } catch (error) {
          settle(
            requestId,
            undefined,
            error instanceof FrameError ? error.code : "unavailable",
          );
        }
      });
    },
    receive(data: unknown): Message | undefined {
      const raw = boundedJson(data);
      if (!envelope(raw, nonce, version)) return;
      const id = typeof raw.requestId === "number" ? raw.requestId : undefined;
      const item = id === undefined ? undefined : pending.get(id);
      if (!validMessage(raw, nonce, version)) {
        if (item) settle(id!, undefined, "invalid-message");
        return;
      }
      if (id !== undefined) {
        if (item)
          settle(
            id,
            raw,
            raw.type === "error"
              ? item.acceptErrorReply
                ? undefined
                : raw.code
              : raw.type !== item.expected
                ? "invalid-message"
                : undefined,
          );
        return;
      }
      return raw;
    },
    dispose(code: FrameErrorCode = "disposed") {
      if (disposed) return;
      disposed = true;
      for (const id of pending.keys()) settle(id, undefined, code);
    },
  };
}
