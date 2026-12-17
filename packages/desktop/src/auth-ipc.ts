import { hostname } from "node:os";

import type { IpcMain } from "electron";

import type { DesktopAuthResult } from "./auth-bridge.js";
import type { createDesktopAuth } from "./desktop-auth.js";
import { requireDesktopFrame } from "./desktop-frame.js";
import { DESKTOP_LANDING, oauthCodeForm } from "./handoff.js";
import type { HandoffExchange } from "./handoff.js";
import { accessTokenForm, DesktopOAuthError } from "./oauth.js";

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
    return report(auth.signOut, warn);
  });
}
