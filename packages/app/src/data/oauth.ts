import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type { AuthorizationInput, OAuthLogin } from "../api/types";

import { followPages } from "./publications";

/**
 * Approve one authorization request after Allow, and answer its one-use
 * code. The page sends the code on to the client's redirect and renders no
 * part of it.
 */
export async function issueAuthorization(
  input: AuthorizationInput,
): Promise<string> {
  const issued = await expectBody((id) =>
    api.POST("/v1/oauth/authorizations", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
  return issued.code;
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
