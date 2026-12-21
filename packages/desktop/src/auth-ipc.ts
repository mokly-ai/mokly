import { hostname } from "node:os";

import type { IpcMain, IpcMainInvokeEvent, WebContents } from "electron";

import type { DesktopAuthResult } from "./auth-bridge.js";
import type { createDesktopAuth } from "./desktop-auth.js";
import { DESKTOP_LANDING, oauthCodeForm } from "./handoff.js";
import type { HandoffExchange } from "./handoff.js";
import { accessTokenForm, DesktopOAuthError } from "./oauth.js";
import { isDesktopAddress } from "./origin.js";

function requireDesktopFrame(event: IpcMainInvokeEvent): URL {
  const frame = event.senderFrame;
  if (frame && frame === event.sender.mainFrame) {
    const address = URL.parse(frame.url);
    if (address && isDesktopAddress(address)) return address;
  }
  throw new Error("Desktop IPC requires the main desktop frame");
}

async function report<T>(
  run: () => Promise<T>,
  warn: (error: unknown) => void,
): Promise<DesktopAuthResult<T>> {
  try {
    return { ok: true, value: await run() };
  } catch (error) {
    if (error instanceof DesktopOAuthError)
      return { ok: false, reason: error.reason, requestId: error.requestId };
    warn(error);
    return { ok: false, reason: "internal-error" };
  }
}

export function installAuthBridge(
  ipc: Pick<IpcMain, "handle">,
  auth: ReturnType<typeof createDesktopAuth>,
  handoff: HandoffExchange,
  warn: (error: unknown) => void,
  signedOut: (sender: WebContents) => void = () => {},
) {
  ipc.handle("desktop-auth:device-label", (event) => {
    requireDesktopFrame(event);
    return hostname();
  });
  ipc.handle(
    "desktop-auth:exchange",
    (event, code: unknown, verifier: unknown) => {
      const address = requireDesktopFrame(event);
      if (
        address.pathname !== DESKTOP_LANDING ||
        typeof code !== "string" ||
        !oauthCodeForm.test(code) ||
        typeof verifier !== "string" ||
        !oauthCodeForm.test(verifier)
      )
        throw new Error("Invalid desktop exchange");
      const finish = handoff.started(code);
      return report(() => auth.exchangeCode(code, verifier), warn).finally(
        finish,
      );
    },
  );
  ipc.handle("desktop-auth:access-token", (event, rejected: unknown) => {
    requireDesktopFrame(event);
    return report(
      () =>
        auth.accessToken(
          typeof rejected === "string" && accessTokenForm.test(rejected)
            ? rejected
            : undefined,
        ),
      warn,
    );
  });
  ipc.handle("desktop-auth:sign-out", (event) => {
    requireDesktopFrame(event);
    return report(auth.signOut, warn).then((result) => {
      // The other tabs show the account that just signed out.
      if (result.ok) signedOut(event.sender);
      return result;
    });
  });
}
