import { knownClient, oauthAuthorizationReturn } from "../api/oauth_clients";
import type { KnownClient } from "../api/oauth_clients";
import { everyScope, isScope } from "../api/scopes";
import type { AuthorizationInput, Scope } from "../api/types";

import { one } from "./provider-query";

/**
 * The authorization request of `/oauth/authorize`, read from its address
 * under the request rules of `oauth-server.md`, against the shared list of
 * known clients. The page reads it before any request.
 */

/** A refusal that the page sends back to the client's redirect. */
export type RequestError =
  "invalid_request" | "unsupported_response_type" | "invalid_scope";

/** A request that the reader can allow. */
export interface AuthorizationRequest {
  client: KnownClient;
  /** What Allow sends, as the address gave it. */
  input: AuthorizationInput;
  /** The scopes that the client asks for, in the order of the scope list. */
  scopes: Scope[];
}

/** What the page makes of its address. */
export type AuthorizationReading =
  /**
   * No known client, or a redirect that the client does not own: the request
   * has nowhere to send its error, so the page shows the invalid state.
   */
  | { kind: "invalid" }
  /** A refused request, answered at the client's own redirect. */
  | { kind: "refused"; error: RequestError; answer: URL }
  | { kind: "valid"; request: AuthorizationRequest };

/** A PKCE `S256` challenge: 43 characters of unpadded base64url. */
const challengeShape = /^[A-Za-z0-9_-]{43}$/;

/** A `state` the server accepts: printable ASCII, one character at least. */
const stateShape = /^[\x20-\x7e]+$/;

/** Whether one optional parameter is absent or given exactly once. */
function atMostOnce(params: URLSearchParams, name: string): boolean {
  return params.getAll(name).length <= 1;
}

/** The scopes of a `scope` value, or nothing when one is not the client's. */
function requestedScopes(
  params: URLSearchParams,
  client: KnownClient,
): Scope[] | undefined {
  const values = params.getAll("scope");
  if (values.length !== 1) return undefined;
  const requested: Scope[] = [];
  for (const value of values[0].split(" ")) {
    if (!isScope(value) || !client.scopes.includes(value)) return undefined;
    requested.push(value);
  }
  return everyScope.filter((scope) => requested.includes(scope));
}

/**
 * The first rule that the request breaks, in the order of the error table:
 * a missing, repeated or malformed parameter other than `scope`, then a
 * response type other than `code`, then the scope.
 */
function requestError(
  params: URLSearchParams,
  client: KnownClient,
): RequestError | undefined {
  const states = params.getAll("state");
  if (
    one(params, "response_type") === undefined ||
    !challengeShape.test(one(params, "code_challenge") ?? "") ||
    one(params, "code_challenge_method") !== "S256" ||
    states.length > 1 ||
    (states.length === 1 && !stateShape.test(states[0])) ||
    !atMostOnce(params, "device_label")
  )
    return "invalid_request";
  if (one(params, "response_type") !== "code")
    return "unsupported_response_type";
  return requestedScopes(params, client) === undefined
    ? "invalid_scope"
    : undefined;
}

/** Read the request of one approval page address. */
export function readAuthorizationRequest(
  search: string,
  appOrigin: string,
): AuthorizationReading {
  const params = new URLSearchParams(search);
  const clientId = one(params, "client_id");
  const client = clientId === undefined ? undefined : knownClient(clientId);
  if (client === undefined || !atMostOnce(params, "redirect_uri"))
    return { kind: "invalid" };
  const redirectUri = params.get("redirect_uri") ?? undefined;
  const states = params.getAll("state");
  const back = {
    client_id: client.id,
    redirect_uri: redirectUri,
    state: states.length === 1 ? states[0] : undefined,
  };
  const error = requestError(params, client);
  const answer = oauthAuthorizationReturn(back, appOrigin, {
    error: error ?? "access_denied",
  });
  if (answer === undefined) return { kind: "invalid" };
  if (error !== undefined) return { kind: "refused", error, answer };
  return {
    kind: "valid",
    request: {
      client,
      input: {
        client_id: client.id,
        response_type: "code",
        redirect_uri: redirectUri,
        scope: params.get("scope") ?? "",
        state: back.state,
        code_challenge: params.get("code_challenge") ?? "",
        code_challenge_method: "S256",
        device_label: one(params, "device_label"),
      },
      scopes: requestedScopes(params, client) ?? [],
    },
  };
}

/** Where Allow sends the browser with the code that it was issued. */
export function allowedAnswer(
  request: AuthorizationRequest,
  appOrigin: string,
  code: string,
): URL | undefined {
  return oauthAuthorizationReturn(request.input, appOrigin, { code });
}

/** Where Cancel sends the browser: the client's redirect, refused. */
export function cancelledAnswer(
  request: AuthorizationRequest,
  appOrigin: string,
): URL | undefined {
  return oauthAuthorizationReturn(request.input, appOrigin, {
    error: "access_denied",
  });
}
