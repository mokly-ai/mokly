import type { FrameErrorCode } from "../frame_adapter.js";
import type { Message } from "../probe/schema.js";

import { FrameError } from "./frame_error.js";
import type { messageTransport, Request } from "./message_transport.js";

interface StateRequest {
  body: Request;
  acceptErrorReply?: boolean;
}
interface Kind {
  active: Call | undefined;
  wanted: Call | undefined;
}
interface Call {
  kind: Kind;
  build(): StateRequest | undefined;
  previous: Call | undefined;
  sent: boolean;
  resolve(reply: Message | undefined): void;
  reject(error: unknown): void;
}

export function messageStateChannel(
  transport: ReturnType<typeof messageTransport>,
) {
  const waiting: Call[] = [];
  let stopped = false;
  let flushing = false;
  let group: { last?: Call } | undefined;
  const remove = (call: Call) => {
    const index = waiting.indexOf(call);
    if (index >= 0) waiting.splice(index, 1);
    if (call.kind.wanted === call) call.kind.wanted = undefined;
    call.sent = true;
  };
  const flush = () => {
    if (stopped || flushing || group) return;
    flushing = true;
    try {
      let changed = true;
      while (changed && !stopped) {
        changed = false;
        for (const call of waiting) {
          if (call.kind.active || (call.previous && !call.previous.sent))
            continue;
          let request: StateRequest | undefined;
          try {
            request = call.build();
          } catch (error) {
            remove(call);
            call.reject(error);
            changed = true;
            break;
          }
          if (request && !transport.hasSlot) continue;
          remove(call);
          changed = true;
          if (!request) {
            call.resolve(undefined);
            break;
          }
          call.kind.active = call;
          const release = () => {
            if (call.kind.active === call) call.kind.active = undefined;
          };
          void transport
            .request(request.body, {
              acceptErrorReply: request.acceptErrorReply ?? false,
              settled: release,
            })
            .then(
              (reply) => {
                release();
                call.resolve(reply);
                flush();
              },
              (error: unknown) => {
                release();
                call.reject(error);
                flush();
              },
            );
          break;
        }
      }
    } finally {
      flushing = false;
    }
  };
  return {
    kind() {
      const kind: Kind = { active: undefined, wanted: undefined };
      return (build: Call["build"]): Promise<Message | undefined> => {
        if (stopped) return Promise.reject(new FrameError("disposed"));
        if (kind.wanted) {
          const replaced = kind.wanted;
          remove(replaced);
          replaced.resolve(undefined);
        }
        return new Promise((resolve, reject) => {
          const call: Call = {
            kind,
            build,
            previous: group?.last,
            sent: false,
            resolve,
            reject,
          };
          kind.wanted = call;
          waiting.push(call);
          if (group) group.last = call;
          flush();
        });
      };
    },
    group<T>(operation: () => T): T {
      const previous = group;
      group = {};
      try {
        return operation();
      } finally {
        group = previous;
        flush();
      }
    },
    flush,
    dispose(code: FrameErrorCode) {
      if (stopped) return;
      stopped = true;
      for (const call of waiting.splice(0)) {
        call.kind.wanted = undefined;
        call.sent = true;
        call.reject(new FrameError(code));
      }
    },
  };
}
