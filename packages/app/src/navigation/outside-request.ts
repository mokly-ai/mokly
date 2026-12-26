import {
  endpointResource,
  outsideRedirect,
  outsideScopes,
} from "../api/outside_clients";
import { isScope } from "../api/scopes";
import type {
  AuthorizationCode,
  AuthorizationInput,
  Scope,
} from "../api/types";

import { one } from "./provider-query";
import { protocolError, requestState } from "./request-rules";
import type { RequestError } from "./request-rules";

/**
 * The authorization request of an outside app, read under the rules of
 * `oauth-outside-apps.md`. The address alone cannot say whether the app owns
 * its redirect, so a refusal waits for the server to confirm both.
 */
export interface OutsideRequest {
  clientId: string;
  /** The redirect as the address gave it, which the server compares. */
  redirectUri: string;
  /** Where every answer goes. */
  redirect: URL;
  state: string | undefined;
  asked: OutsideAsked;
}

/** What the app asks for, or the first rule that its request breaks. */
export type OutsideAsked =
  | { error: RequestError }
  | {
      error?: undefined;
      /** What Allow sends, beside the name that the page shows. */
      input: Omit<AuthorizationInput, "client_name">;
      scopes: readonly Scope[];
    };

/** What the page answers at the app's redirect. */
type OutsideAnswer =
  AuthorizationCode | { error: RequestError | "access_denied"; iss: string };

/**
 * The scopes that the app gets: those it names of the ones an outside app can
 * hold, or all of these when it names none. Nothing when it names only others.
 */
function grantedScopes(params: URLSearchParams): readonly Scope[] | undefined {
  const values = params.getAll("scope");
  if (values.length > 1) return undefined;
  const named = (values[0] ?? "").split(" ").filter((value) => value !== "");
  if (named.length === 0) return outsideScopes;
  const asked = named.filter(isScope);
  const granted = outsideScopes.filter((scope) => asked.includes(scope));
  return granted.length === 0 ? undefined : granted;
}

/** Read what the app asks for, under the order of the error table. */
function readAsked(
  params: URLSearchParams,
  redirectUri: string,
  apiOrigin: string,
): OutsideAsked {
  const error = protocolError(params, ["resource"]);
  if (error !== undefined) return { error };
  const scopes = grantedScopes(params);
  if (scopes === undefined) return { error: "invalid_scope" };
  const resource = params.get("resource") ?? undefined;
  if (resource !== undefined && resource !== endpointResource(apiOrigin))
    return { error: "invalid_target" };
  return {
    input: {
      client_id: params.get("client_id") ?? "",
      response_type: "code",
      redirect_uri: redirectUri,
      scope: scopes.join(" "),
      resource,
      state: requestState(params),
      code_challenge: params.get("code_challenge") ?? "",
      code_challenge_method: "S256",
    },
    scopes,
  };
}

/** Read an outside app's request, or nothing without an app and a redirect. */
export function readOutsideRequest(
  params: URLSearchParams,
  apiOrigin: string,
): OutsideRequest | undefined {
  const clientId = one(params, "client_id");
  const redirectUri = one(params, "redirect_uri");
  if (clientId === undefined || redirectUri === undefined) return undefined;
  const redirect = outsideRedirect(redirectUri);
  if (redirect === undefined) return undefined;
  return {
    clientId,
    redirectUri,
    redirect,
    state: requestState(params),
    asked: readAsked(params, redirectUri, apiOrigin),
  };
}

/**
 * Where one answer sends the browser. The redirect keeps the query that the
 * app gave it, and `iss` tells an app of many servers which one answered.
 */
export function outsideAnswer(
  request: OutsideRequest,
  result: OutsideAnswer,
): URL {
  const answer = new URLSearchParams(
    "error" in result ? { error: result.error } : { code: result.code },
  );
  answer.set("iss", result.iss);
  if (request.state !== undefined) answer.set("state", request.state);
  const target = new URL(request.redirect);
  target.search =
    (target.search === "" ? "?" : target.search + "&") + answer.toString();
  return target;
}
