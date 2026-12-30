import { one } from "./provider-query";

/** A refusal that the approval page sends back to the client's redirect. */
export type RequestError =
  | "invalid_request"
  | "unsupported_response_type"
  | "invalid_scope"
  | "invalid_target";

/** A PKCE `S256` challenge: 43 characters of unpadded base64url. */
const challengeShape = /^[A-Za-z0-9_-]{43}$/;

/** A `state` the server accepts: printable ASCII, one character at least. */
const stateShape = /^[\x20-\x7e]+$/;

/** Whether one optional parameter is absent or given exactly once. */
export function atMostOnce(params: URLSearchParams, name: string): boolean {
  return params.getAll(name).length <= 1;
}

/** The request's `state`, which each answer repeats, unless it is repeated. */
export function requestState(params: URLSearchParams): string | undefined {
  const states = params.getAll("state");
  return states.length === 1 ? states[0] : undefined;
}

/**
 * The first rule of every client that the request breaks, in the order of the
 * error table of `oauth-server.md`: a missing, repeated or malformed parameter
 * other than `scope`, then a response type other than `code`. `optional` names
 * the parameters of the client's own that may be absent.
 */
export function protocolError(
  params: URLSearchParams,
  optional: readonly string[],
): RequestError | undefined {
  const state = params.get("state");
  if (
    one(params, "response_type") === undefined ||
    !challengeShape.test(one(params, "code_challenge") ?? "") ||
    one(params, "code_challenge_method") !== "S256" ||
    (state !== null && !stateShape.test(state)) ||
    ![...optional, "state"].every((name) => atMostOnce(params, name))
  )
    return "invalid_request";
  return one(params, "response_type") === "code"
    ? undefined
    : "unsupported_response_type";
}
