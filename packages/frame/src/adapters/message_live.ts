import type { FrameEvent } from "../frame_adapter.js";
import type { LiveState, Message } from "../probe/schema.js";

import { FrameError } from "./frame_error.js";
import type { messageTransport, Request } from "./message_transport.js";

const START_LIMIT = 15_000;

export function messageLive(
  win: Window,
  transport: ReturnType<typeof messageTransport>,
  disposed: () => boolean,
  notify: (event: FrameEvent) => void,
  dispose: () => void,
) {
  let called = false;
  let state: "starting" | LiveState | undefined;
  let timer: number | undefined;
  const clear = () => win.clearTimeout(timer);
  const receive = (next: LiveState) => {
    if (state !== "starting" && !(state === "ready" && next === "failed"))
      return;
    clear();
    state = next;
    notify({ type: "live", state: next });
  };
  return {
    async start() {
      if (disposed()) throw new FrameError("disposed");
      if (called || transport.version < 11) throw new FrameError("unavailable");
      called = true;
      await transport.request({ type: "live-start" });
    },
    replied(type: Request["type"], reply: Message | undefined) {
      if (type !== "live-start" || reply?.type !== "ack") return;
      state = "starting";
      timer = win.setTimeout(() => {
        receive("failed");
        dispose();
      }, START_LIMIT);
    },
    receive,
    clear,
  };
}
