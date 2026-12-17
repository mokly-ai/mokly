import { desktopDeviceLabel } from "../api/desktop-auth";
import { knownOAuthClient } from "../api/oauth_clients";

import { validateReturnTo } from "./return-to";
import { openOnWeb } from "./web-setup";

/** The tab-scoped storage key the window keeps its verifier under. */
export const desktopVerifierKey = "mkc:desktop-sign-in";

interface DesktopSignIn {
  verifier: string;
  returnTo: string;
}

/** A verifier: 32 random bytes as 64 lowercase hex digits. */
const verifierForm = /^[0-9a-f]{64}$/;

function browserStorage(): Storage | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    return window.sessionStorage;
  } catch {
    return undefined;
  }
}

/** A new verifier: 32 cryptographically random bytes as 64 lowercase hex. */
export function createVerifier(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  const digits = Array.from(bytes, (byte) =>
    byte.toString(16).padStart(2, "0"),
  );
  return digits.join("");
}

/**
 * The S256 challenge of one verifier: the base64url encoding, without padding,
 * of the SHA-256 digest of the verifier's text.
 */
export async function challengeFor(verifier: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  let binary = "";
  for (const byte of new Uint8Array(digest)) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * Keep the window's verifier in this tab in place of any earlier one. A store
 * the browser refuses keeps nothing, and the landing then finds no verifier,
 * which is the recovery it already draws.
 */
export function storeDesktopSignIn(attempt: DesktopSignIn): void {
  try {
    browserStorage()?.setItem(desktopVerifierKey, JSON.stringify(attempt));
  } catch {
    // Nothing kept: the landing draws the expired sign-in.
  }
}

/** The flow this tab keeps, read without taking it. */
export function keptDesktopSignIn(): DesktopSignIn | undefined {
  try {
    const raw = browserStorage()?.getItem(desktopVerifierKey);
    if (!raw) return;
    const value: unknown = JSON.parse(raw);
    if (
      typeof value === "object" &&
      value !== null &&
      "verifier" in value &&
      typeof value.verifier === "string" &&
      verifierForm.test(value.verifier) &&
      "returnTo" in value &&
      typeof value.returnTo === "string"
    )
      return { verifier: value.verifier, returnTo: value.returnTo };
  } catch {
    return undefined;
  }
}

/**
 * Take the window's verifier out of this tab, once. Taking removes it, so a
 * reload or a later landing finds none. Anything in its place that is not a
 * verifier is removed the same way and read as none.
 */
export function takeDesktopSignIn(): DesktopSignIn | undefined {
  const value = keptDesktopSignIn();
  try {
    browserStorage()?.removeItem(desktopVerifierKey);
  } catch {
    return undefined;
  }
  return value;
}

/** Open the approval page for the flow already held by this window. */
async function openDesktopApproval(attempt: DesktopSignIn): Promise<void> {
  const client = knownOAuthClient("mokly-desktop");
  const redirect = client?.redirects.find((rule) => "uri" in rule);
  if (!client || !redirect?.uri)
    throw new Error("Missing desktop OAuth client");
  const [challenge, deviceLabel] = await Promise.all([
    challengeFor(attempt.verifier),
    desktopDeviceLabel(),
  ]);
  const request = new URLSearchParams({
    response_type: "code",
    client_id: client.id,
    redirect_uri: redirect.uri,
    scope: client.scopes.join(" "),
    code_challenge: challenge,
    code_challenge_method: "S256",
    device_label: deviceLabel,
  });
  openOnWeb("/oauth/authorize?" + request);
}

/**
 * Open the window's sign-in with `returnTo` as the page that the window
 * returns to. The window keeps one flow: a flow that this tab keeps keeps its
 * verifier, so an approval page opened for it earlier still answers, and
 * gets this return. With no kept flow, a new verifier starts one. Either way
 * the tab keeps the flow, then the approval page opens.
 */
export async function openDesktopSignIn(
  returnTo: string,
): Promise<DesktopSignIn> {
  const attempt = {
    verifier: keptDesktopSignIn()?.verifier ?? createVerifier(),
    returnTo: validateReturnTo(returnTo),
  };
  storeDesktopSignIn(attempt);
  await openDesktopApproval(attempt);
  return attempt;
}
