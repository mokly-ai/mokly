import { desktopDeviceLabel } from "../api/desktop-auth";
import { knownOAuthClient } from "../api/oauth_clients";
import type { DesktopGrantResult } from "../api/types";

import { connectDesktopPath } from "./paths";
import { one } from "./provider-query";
import { defaultDestination, validateReturnTo } from "./return-to";
import { openOnWeb } from "./web-setup";

/** The tab-scoped storage key the window keeps its verifier under. */
export const desktopVerifierKey = "mkc:desktop-sign-in";

interface DesktopSignIn {
  verifier: string;
  returnTo: string;
}

/** A verifier: 32 random bytes as 64 lowercase hex digits. */
const verifierForm = /^[0-9a-f]{64}$/;

/** The S256 challenge the API admits: 43 base64url characters. */
const challengeForm = /^[A-Za-z0-9_-]{43}$/;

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

/**
 * The connect page for one challenge, as a root-relative address. It carries
 * the entry screen's validated `returnTo`, except the default destination: an
 * entry screen with no `returnTo` holds the default, and the API restores the
 * default for a grant requested without one.
 */
export function connectDesktopAddress(
  challenge: string,
  returnTo: string,
): string {
  const query = "?challenge=" + encodeURIComponent(challenge);
  return returnTo === defaultDestination
    ? connectDesktopPath + query
    : connectDesktopPath + query + "&returnTo=" + encodeURIComponent(returnTo);
}

/** Open the approval page for the flow already held by this window. */
export async function openDesktopApproval(
  attempt: DesktopSignIn,
): Promise<void> {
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
 * Start desktop sign-in from the window's entry screen: create a verifier, keep
 * it and the destination in this tab, then open the approval page.
 */
export async function startDesktopSignIn(
  returnTo: string,
): Promise<DesktopSignIn> {
  const attempt = {
    verifier: createVerifier(),
    returnTo: validateReturnTo(returnTo),
  };
  storeDesktopSignIn(attempt);
  await openDesktopApproval(attempt);
  return attempt;
}

/**
 * The connect page's one challenge, or nothing when its query does not carry
 * exactly one value of 43 base64url characters.
 */
export function connectChallenge(search: string): string | undefined {
  const value = one(new URLSearchParams(search), "challenge");
  return value !== undefined && challengeForm.test(value) ? value : undefined;
}

/**
 * The scheme address that hands one grant to the desktop app: the desktop
 * landing on the `mokly` scheme that `app.json` declares, with the grant in the
 * fragment, which is exactly the address the shell accepts.
 */
export function desktopGrantAddress(grant: string): string {
  const fragment = new URLSearchParams({ grant }).toString();
  return "mokly://auth/desktop/callback#" + fragment;
}

/**
 * Whether the grant the connect page holds can be handed to the app again at
 * `now`, in milliseconds since the epoch: it has not expired. A press after
 * it expires requests a new one.
 */
export function reusableGrant(
  held: DesktopGrantResult | undefined,
  now: number,
): held is DesktopGrantResult {
  return held !== undefined && now < Date.parse(held.expiresAt);
}
