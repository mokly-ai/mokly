import { randomUUID } from "node:crypto";

import type { components } from "../../app/src/api/generated/schema";

import type { DesktopAuthFailure } from "./auth-bridge.js";
import { DESKTOP_REDIRECT } from "./handoff.js";
import { DESKTOP_ORIGIN } from "./origin.js";

type Schemas = components["schemas"];
export type OAuthTokens = Pick<
  Schemas["OAuthTokenView"],
  "access_token" | "refresh_token" | "expires_in"
>;

export const accessTokenForm = /^mka_[0-9a-f]{64}$/;
export const refreshTokenForm = /^mkr_[0-9a-f]{64}$/;
const clientId = "mokly-desktop";

function readTokens(value: unknown): OAuthTokens | undefined {
  if (
    typeof value !== "object" ||
    value === null ||
    !("access_token" in value) ||
    typeof value.access_token !== "string" ||
    !accessTokenForm.test(value.access_token) ||
    !("refresh_token" in value) ||
    typeof value.refresh_token !== "string" ||
    !refreshTokenForm.test(value.refresh_token) ||
    !("token_type" in value) ||
    value.token_type !== "Bearer" ||
    !("expires_in" in value) ||
    typeof value.expires_in !== "number" ||
    !Number.isSafeInteger(value.expires_in) ||
    value.expires_in <= 0
  )
    return undefined;
  return {
    access_token: value.access_token,
    refresh_token: value.refresh_token,
    expires_in: value.expires_in,
  };
}

export class DesktopOAuthError extends Error {
  constructor(
    readonly reason: DesktopAuthFailure["reason"],
    readonly requestId: string,
  ) {
    super(reason);
  }
}

export function desktopOAuth(
  apiOrigin: string,
  send: (url: string, init: RequestInit) => Promise<Response>,
) {
  async function post(
    path: "/v1/oauth/token" | "/v1/oauth/revoke",
    body: Schemas["TokenInput"] | Schemas["RevokeTokenInput"],
  ) {
    const requestId = randomUUID();
    let response: Response;
    try {
      response = await send(apiOrigin + path, {
        method: "POST",
        credentials: "omit",
        redirect: "error",
        headers: { Origin: DESKTOP_ORIGIN, "X-Request-ID": requestId },
        body: new URLSearchParams({ ...body }),
      });
    } catch {
      throw new DesktopOAuthError("unavailable", requestId);
    }
    const reference = response.headers.get("x-request-id") ?? requestId;
    if (path === "/v1/oauth/revoke" && response.ok) return { reference };
    const answer: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      if (
        response.status === 400 &&
        typeof answer === "object" &&
        answer !== null &&
        "error" in answer &&
        answer.error === "invalid_grant"
      )
        throw new DesktopOAuthError("invalid_grant", reference);
      throw new DesktopOAuthError(
        response.status === 429 ? "unavailable" : "internal-error",
        reference,
      );
    }
    return { reference, answer };
  }

  async function tokens(body: Schemas["TokenInput"]): Promise<OAuthTokens> {
    const { answer, reference } = await post("/v1/oauth/token", body);
    const value = readTokens(answer);
    if (value === undefined)
      throw new DesktopOAuthError("internal-error", reference);
    return value;
  }

  return {
    exchangeCode: (code: string, verifier: string) =>
      tokens({
        grant_type: "authorization_code",
        code,
        code_verifier: verifier,
        client_id: clientId,
        redirect_uri: DESKTOP_REDIRECT,
      }),
    refresh: (token: string) =>
      tokens({
        grant_type: "refresh_token",
        refresh_token: token,
        client_id: clientId,
      }),
    revoke: async (token: string) => {
      await post("/v1/oauth/revoke", {
        client_id: clientId,
        token,
        token_type_hint: "refresh_token",
      });
    },
  };
}
