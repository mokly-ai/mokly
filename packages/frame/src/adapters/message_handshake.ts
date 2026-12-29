import { earlierHandshake } from "./earlier_probe.js";
import type { messageTransport } from "./message_transport.js";

/** The random name of one mount's session. */
export function sessionNonce(win: Window): string {
  const bytes = win.crypto.getRandomValues(new Uint8Array(16));
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * The handshake of a mount whose document has loaded. `fail` hears `timeout`
 * when no probe answers within five seconds, and no code when no message can
 * go out.
 */
export function messageHandshake(
  win: Window,
  nonce: string,
  transport: ReturnType<typeof messageTransport>,
  post: (json: string) => void,
  fail: (code?: "timeout") => void,
) {
  let timer: number | undefined;
  const end = () => win.clearTimeout(timer);
  return {
    greet() {
      end();
      timer = win.setTimeout(() => fail("timeout"), 5000);
      try {
        transport.send({ type: "hello" });
        // A page that an earlier Mokly built answers only its own version.
        for (const message of earlierHandshake(nonce)) post(message);
      } catch {
        fail();
      }
    },
    end,
  };
}
