import outside from "../../../../crates/mkc-domain/data/outside-app-scopes.json";
import refused from "../../../../crates/mkc-domain/data/refused-oauth-redirect-schemes.json";

import { isScope } from "./scopes";
import type { OAuthLogin, OutsideApp, Scope } from "./types";

/**
 * The words about an outside app: the badge of a name that Mokly has not
 * checked, and what stands in the place of a domain. The approval page runs on
 * the app's own computer, and Signed-in apps can be read on another one.
 */
export const outsideWords = {
  notVerified: "Not verified",
  onThisComputer: "An app on this computer",
  onAComputer: "An app on a computer",
} as const;

/** The scopes that an outside app can hold, in the order of the scope list. */
export const outsideScopes: readonly Scope[] = outside.filter(isScope);

/** The one resource that an outside app may name: the MCP endpoint. */
export function endpointResource(apiOrigin: string): string {
  return apiOrigin + "/mcp";
}

/** The outside app of one login, or nothing for a login of a Mokly client. */
export function outsideLogin(login: OAuthLogin): OutsideApp | undefined {
  return login.name === undefined
    ? undefined
    : {
        name: login.name,
        host: login.host ?? null,
        verified: login.verified === true,
      };
}

/** The longest redirect that the server keeps, in bytes. */
const longestRedirect = 2048;

/** The scheme, then the authority up to its path or its query. */
const redirectShape = /^[a-z][a-z0-9+.-]*:\/\/([^/?]+)/i;

/** A character that no redirect holds, a fragment's mark included. */
const refusedCharacter = /[\p{Cc} \\#]/u;

/** The three loopback hosts, with a port or without one. */
const loopbackAuthority = /^(?:127\.0\.0\.1|\[::1\]|localhost)(?::[0-9]+)?$/i;

/** Whether a private scheme may open an app, under the shared refused list. */
function opensApp(scheme: string): boolean {
  return (
    !refused.schemes.includes(scheme) &&
    !refused.prefixes.some((prefix) => scheme.startsWith(prefix))
  );
}

/**
 * The address of an outside app's redirect, or nothing for one that the
 * redirect rules of `oauth-outside-apps.md` refuse. The page opens no other
 * address, whatever the server says about the app.
 */
export function outsideRedirect(raw: string): URL | undefined {
  if (
    new TextEncoder().encode(raw).length > longestRedirect ||
    refusedCharacter.test(raw)
  )
    return undefined;
  const authority = redirectShape.exec(raw)?.[1];
  if (authority === undefined || authority.includes("@")) return undefined;
  if (!URL.canParse(raw)) return undefined;
  const address = new URL(raw);
  switch (address.protocol) {
    case "https:":
      return address;
    case "http:":
      return loopbackAuthority.test(authority) ? address : undefined;
    default:
      return opensApp(address.protocol.slice(0, -1)) ? address : undefined;
  }
}
