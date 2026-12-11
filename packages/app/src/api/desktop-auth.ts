import type {
  DesktopAuthBridge,
  DesktopAuthResult,
} from "../../../desktop/src/auth-bridge";

import { ApiError, unexpectedError } from "./errors";

declare global {
  interface Window {
    moklyDesktopAuth?: DesktopAuthBridge;
  }
}

function bridge(): DesktopAuthBridge {
  if (typeof window === "undefined" || !window.moklyDesktopAuth)
    throw unexpectedError();
  return window.moklyDesktopAuth;
}

async function checked<T>(pending: Promise<DesktopAuthResult<T>>): Promise<T> {
  const result = await pending;
  if (result.ok) return result.value;
  throw new ApiError({
    code: result.reason === "unavailable" ? "unavailable" : "internal",
    reason: result.reason,
    message: "Something went wrong.",
    requestId: result.requestId ?? "",
    status: 0,
  });
}

export function desktopDeviceLabel(): Promise<string> {
  return bridge().deviceLabel();
}

export async function exchangeDesktopCode(code: string, verifier: string) {
  await checked(bridge().exchangeCode(code, verifier));
}

export async function desktopAccessToken(rejected?: string) {
  return checked(bridge().accessToken(rejected));
}

export async function signOutDesktop() {
  await checked(bridge().signOut());
}
