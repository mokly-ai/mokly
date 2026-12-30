import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type {
  AuthorizationCode,
  AuthorizationInput,
  OAuthLogin,
  OutsideApp,
} from "../api/types";

import { followPages } from "./publications";

/** What the server says about an outside app that names this redirect. */
export function readOutsideApp(
  clientId: string,
  redirectUri: string,
): Promise<OutsideApp> {
  return expectBody((id) =>
    api.GET("/v1/oauth/client", {
      params: { query: { clientId, redirectUri } },
      headers: correlationHeader(id),
    }),
  );
}

/**
 * Approve one authorization request after Allow, and answer its one-use
 * code. The page sends the code on to the client's redirect and renders no
 * part of it.
 */
export function issueAuthorization(
  input: AuthorizationInput,
): Promise<AuthorizationCode> {
  return expectBody((id) =>
    api.POST("/v1/oauth/authorizations", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Every signed-in app of the reader, across the list's pages. */
export async function listLogins(): Promise<OAuthLogin[]> {
  const listed = await followPages((cursor) =>
    expectBody((id) =>
      api.GET("/v1/account/logins", {
        params: { query: { cursor } },
        headers: correlationHeader(id),
      }),
    ),
  );
  return listed.items;
}

/** Revoke one signed-in app of the reader, at once. */
export function revokeLogin(loginId: string): Promise<void> {
  return expectData((id) =>
    api.DELETE("/v1/account/logins/{loginId}", {
      params: { path: { loginId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}
