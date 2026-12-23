import { knownClient, oauthAuthorizationReturn } from "../api/oauth_clients";
import type { KnownClient } from "../api/oauth_clients";
import { everyScope, isScope } from "../api/scopes";
import type { AuthorizationInput, Scope } from "../api/types";

import { readOutsideRequest } from "./outside-request";
import type { OutsideRequest } from "./outside-request";
import { PromptAnswer } from "./prompt-answer";
import { one } from "./provider-query";
import { atMostOnce, protocolError, requestState } from "./request-rules";
import type { RequestError } from "./request-rules";

/**
 * The authorization request of `/oauth/authorize`, read from its address
 * under the request rules of `oauth-server.md`, against the shared list of
 * known clients. The page reads it before any request.
 */

/** A request of a known client that the reader can allow. */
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
   * No client, or a redirect that the client may not use: the request has
   * nowhere to send its error, so the page shows the invalid state.
   */
  | { kind: "invalid" }
  /** A refused request, answered at the client's own redirect. */
  | { kind: "refused"; error: RequestError; answer: PromptAnswer }
  | { kind: "valid"; request: AuthorizationRequest }
  /** A client that only the server can name, whatever its request holds. */
  | { kind: "outside"; request: OutsideRequest };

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

/** The first rule that the request breaks, in the order of the error table. */
function requestError(
  params: URLSearchParams,
  client: KnownClient,
): RequestError | undefined {
  const error = protocolError(params, ["device_label", "resource"]);
  if (error !== undefined) return error;
  if (requestedScopes(params, client) === undefined) return "invalid_scope";
  return params.has("resource") ? "invalid_target" : undefined;
}

/** Read the request of one approval page address. */
export function readAuthorizationRequest(
  search: string,
  appOrigin: string,
  apiOrigin: string,
): AuthorizationReading {
  const params = new URLSearchParams(search);
  const clientId = one(params, "client_id");
  const client = clientId === undefined ? undefined : knownClient(clientId);
  if (client === undefined) {
    const request = readOutsideRequest(params, apiOrigin);
    return request ? { kind: "outside", request } : { kind: "invalid" };
  }
  if (!atMostOnce(params, "redirect_uri")) return { kind: "invalid" };
  const redirectUri = params.get("redirect_uri") ?? undefined;
  const back = {
    client_id: client.id,
    redirect_uri: redirectUri,
    state: requestState(params),
  };
  const error = requestError(params, client);
  const answer = oauthAuthorizationReturn(back, appOrigin, {
    error: error ?? "access_denied",
  });
  if (answer === undefined) return { kind: "invalid" };
  if (error !== undefined)
    return {
      kind: "refused",
      error,
      answer: PromptAnswer.ofKnownClient(answer),
    };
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
