import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type { ApiKey, ApiKeyCreated } from "../api/types";

/** Publishing tokens of one project; a secret is never in this answer. */
export async function listTokens(projectId: string): Promise<ApiKey[]> {
  const page = await expectBody((id) =>
    api.GET("/v1/projects/{projectId}/api-keys", {
      params: { path: { projectId } },
      headers: correlationHeader(id),
    }),
  );
  return page.items;
}

/** Create a token; its secret is returned exactly once, here. */
export function createToken(
  projectId: string,
  name: string,
): Promise<ApiKeyCreated> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/api-keys", {
      params: { path: { projectId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body: { name, scopes: ["publish"], expiresIn: "never" },
    }),
  );
}

/** Revoke a token; revocation is idempotent and keeps its metadata. */
export function revokeToken(projectId: string, tokenId: string): Promise<void> {
  return expectData((id) =>
    api.DELETE("/v1/projects/{projectId}/api-keys/{keyId}", {
      params: {
        path: { projectId, keyId: tokenId },
        header: mutationHeaders(),
      },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}
