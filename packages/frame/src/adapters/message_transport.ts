import type { FrameErrorCode } from "../frame_adapter.js";
import { validMessage } from "../probe/frame_messages.js";
import {
  encodeMessage,
  envelope,
  WIRE_VERSION,
  type CanvasKeysRequest,
  type ElementRequest,
  type InspectRequest,
  type LiveStartRequest,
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
import { listReplyParts } from "./list_reply_parts.js";

interface Pending {
  requestType: Request["type"];
  expected:
    | "ack"
    | "boundaries"
    | "box-model"
    | "content-box"
    | "element-boundaries"
    | "element-layers";
  acceptErrorReply: boolean;
  resolve(message: Message): void;
  reject(error: FrameError): void;
  timer: number;
  parts?: ReturnType<typeof listReplyParts>;
  settled?: () => void;
}
export type Request =
  | ElementRequest
  | InspectRequest
  | CanvasKeysRequest
  | LiveStartRequest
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
interface RequestObserver {
  sent(request: Request, requestId: number): void;
  replied(type: Request["type"], requestId: number, reply?: Message): void;
  settled?(): void;
  disposed?(code: FrameErrorCode): void;
}
interface RequestOptions {
  acceptErrorReply?: boolean;
  settled?: () => void;
}
const replies: Partial<Record<Request["type"], Pending["expected"]>> = {
  list: "boundaries",
  measure: "box-model",
  "measure-content": "content-box",
  "list-layers": "element-layers",
  "list-elements": "element-boundaries",
  "measure-element": "box-model",
};

/** Bounded request/reply state, independent of the DOM and probe implementation. */
export function messageTransport(
  win: Window,
  nonce: string,
  post: (json: string) => void,
  timeout: () => void,
  observer: RequestObserver,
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
    item.settled?.();
    if (code) item.reject(new FrameError(code));
    else item.resolve(message!);
    if (!disposed && code !== "timeout") observer.settled?.();
  };
  return {
    get hasSlot() {
      return !disposed && pending.size < 16;
    },
    /** The wire version that the session speaks. */
    get version(): WireVersion {
      return version;
    },
    /** Speak an earlier wire version, whose probe answered the handshake. */
    useVersion(earlier: WireVersion) {
      version = earlier;
    },
    send,
    /** Give a check whether a request that waits now still waits then. */
    unanswered(): () => boolean {
      const waiting = [...pending.keys()];
      return () => waiting.some((id) => pending.has(id));
    },
    request(
      body: Request,
      { acceptErrorReply = false, settled }: RequestOptions = {},
    ): Promise<Message> {
      if (disposed) return Promise.reject(new FrameError("disposed"));
      if (pending.size >= 16 || next === Number.MAX_SAFE_INTEGER)
        return Promise.reject(new FrameError("limit"));
      const requestId = ++next;
      return new Promise((resolve, reject) => {
        pending.set(requestId, {
          resolve,
          reject,
          requestType: body.type,
          expected: replies[body.type] ?? "ack",
          acceptErrorReply,
          ...(settled ? { settled } : {}),
          timer: win.setTimeout(() => {
            settle(requestId, undefined, "timeout");
            timeout();
          }, 5000),
        });
        try {
          send({ ...body, requestId });
          observer.sent(body, requestId);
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
      let reply = validMessage(raw, nonce, version) ? raw : undefined;
      if (id === undefined || raw.type === "live-state") return reply;
      const item = pending.get(id);
      if (!item) return;
      if (
        reply?.type === item.expected &&
        (reply.type === "boundaries" ||
          reply.type === "element-boundaries" ||
          reply.type === "element-layers") &&
        (reply.more || item.parts)
      ) {
        try {
          item.parts ??= listReplyParts(reply.type);
          reply = item.parts(reply);
          if (!reply) return;
        } catch {
          reply = undefined;
        }
      }
      observer.replied(item.requestType, id, reply);
      let code: FrameErrorCode | undefined;
      if (reply?.type === "error") {
        if (!item.acceptErrorReply) code = reply.code;
      } else if (reply?.type !== item.expected) code = "invalid-message";
      settle(id, reply, code);
    },
    dispose(code: FrameErrorCode = "disposed") {
      if (disposed) return;
      disposed = true;
      observer.disposed?.(code);
      for (const id of pending.keys()) settle(id, undefined, code);
    },
  };
}
