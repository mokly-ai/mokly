import clients from "../../../../crates/mkc-domain/data/oauth-clients.json";

import type { components } from "./generated/schema";
import { outsideLogin } from "./outside_clients";
import { isScope } from "./scopes";
import type { OAuthLogin, Scope } from "./types";

type AuthorizationReturn = Pick<
  components["schemas"]["AuthorizationInput"],
  "client_id" | "redirect_uri" | "state"
>;

type AuthorizationResult =
  | Pick<components["schemas"]["AuthorizationCodeView"], "code">
  | {
      error:
        | "access_denied"
        | "invalid_request"
        | "invalid_scope"
        | "invalid_target"
        | "unsupported_response_type";
    };

/** The IDs of the known clients that the shared fixture lists. */
export type KnownClientId = "mokly-cli" | "mokly-desktop";

/**
 * What the screens say about one known client around the name that the
 * shared fixture gives it: the approval page's tab, which names Mokly only in
 * its suffix, what Allow does while it runs, and the control that revokes one
 * of the client's sign-ins and what it does while it runs.
 */
export interface ClientWords {
  tab: string;
  allowing: string;
  revoke: string;
  revoking: string;
}

/** The words of each known client, written out in full for each one. */
export const clientWords = {
  "mokly-cli": {
    tab: "Sign in to the CLI",
    allowing: "Allowing the Mokly CLI",
    revoke: "Revoke Mokly CLI",
    revoking: "Revoking Mokly CLI",
  },
  "mokly-desktop": {
    tab: "Sign in to the app",
    allowing: "Allowing the Mokly app",
    revoke: "Revoke Mokly app",
    revoking: "Revoking Mokly app",
  },
} as const satisfies Record<KnownClientId, ClientWords>;

/** One known client, as the screens name it and check its requests. */
export interface KnownClient {
  id: KnownClientId;
  /** The name a person reads, such as `Mokly CLI`. */
  name: string;
  /** The scopes that the client may ask for. */
  scopes: readonly Scope[];
  words: ClientWords;
}

function isKnownClientId(id: string): id is KnownClientId {
  return Object.hasOwn(clientWords, id);
}

/** The known client with this ID, or nothing for an ID the list lacks. */
export function knownClient(id: string): KnownClient | undefined {
  const client = clients.find((entry) => entry.id === id);
  if (client === undefined || !isKnownClientId(client.id)) return undefined;
  return {
    id: client.id,
    name: client.name,
    scopes: client.scopes.filter(isScope),
    words: clientWords[client.id],
  };
}

/**
 * What Signed-in apps calls the client of one login: its known name and
 * words, the name that an outside app gave, or, for a client the list no
 * longer has, its ID.
 */
export function loginClient(
  login: OAuthLogin,
): Pick<KnownClient, "name"> & Pick<ClientWords, "revoke" | "revoking"> {
  const client = knownClient(login.clientId);
  if (client !== undefined)
    return {
      name: client.name,
      revoke: client.words.revoke,
      revoking: client.words.revoking,
    };
  const name = outsideLogin(login)?.name ?? login.clientId;
  return { name, revoke: "Revoke " + name, revoking: "Revoking " + name };
}

export function knownOAuthClient(id: string) {
  return clients.find((client) => client.id === id);
}

export function oauthAuthorizationReturn(
  request: AuthorizationReturn,
  appOrigin: string,
  result: AuthorizationResult,
): URL | undefined {
  const client = knownOAuthClient(request.client_id);
  if (!client) return undefined;
  const redirect = client.redirects.find((rule) => {
    if ("uri" in rule)
      return (
        request.redirect_uri === rule.uri ||
        (request.redirect_uri === undefined && client.redirects.length === 1)
      );
    if (rule.kind === "app")
      return request.redirect_uri === appOrigin + rule.path;
    if (!request.redirect_uri || !rule.prefix) return false;
    const uri = request.redirect_uri;
    if (!uri.startsWith(rule.prefix) || !uri.endsWith(rule.path)) return false;
    const port = uri.slice(rule.prefix.length, -rule.path.length);
    return /^[0-9]+$/.test(port) && Number(port) <= 65535;
  });
  if (!redirect) return undefined;
  const uri = "uri" in redirect ? redirect.uri : request.redirect_uri;
  if (!uri) return undefined;
  const target = new URL(uri);
  if ("error" in result) target.searchParams.set("error", result.error);
  else target.searchParams.set("code", result.code);
  if (request.state !== undefined)
    target.searchParams.set("state", request.state);
  return target;
}
