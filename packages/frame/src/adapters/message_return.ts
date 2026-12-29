import type { messageTransport } from "./message_transport.js";

/**
 * The check of a ready mount after the host page returns from the browser's
 * cache. The adapter says `hello` again, and the probe's `ready` proves that
 * the frame still answers. `lost` hears that it does not: no `ready` came
 * within five seconds, or a request from before the return got no reply,
 * because the browser dropped its message.
 */
export function messageReturn(
  win: Window,
  transport: ReturnType<typeof messageTransport>,
  lost: () => void,
) {
  let open = false;
  let timer: number | undefined;
  let unanswered = () => false;
  const end = () => {
    open = false;
    win.clearTimeout(timer);
  };
  return {
    /** Whether the host page is away, or the frame has not answered since. */
    get open() {
      return open;
    },
    leave() {
      open = true;
    },
    ask() {
      win.clearTimeout(timer);
      unanswered = transport.unanswered();
      timer = win.setTimeout(lost, 5000);
      try {
        transport.send({ type: "hello" });
      } catch {
        lost();
      }
    },
    answered() {
      if (!open) return;
      end();
      if (unanswered()) lost();
    },
    end,
  };
}
