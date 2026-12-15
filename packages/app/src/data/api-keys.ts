import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type {
  ApiKey,
  ApiKeyCreated,
  CreatePersonalApiKey,
  CreateProjectApiKey,
} from "../api/types";

import { followPages } from "./publications";

/**
 * The API keys of both owners, each call one API operation. No list or read
 * answers a secret: only the creation answers it, once.
 */

/** Every key of one project, revoked ones included, across the pages. */
export async function listProjectKeys(projectId: string): Promise<ApiKey[]> {
  const listed = await followPages((cursor) =>
    expectBody((id) =>
      api.GET("/v1/projects/{projectId}/api-keys", {
        params: { path: { projectId }, query: { cursor } },
        headers: correlationHeader(id),
      }),
    ),
  );
  return listed.items;
}

/** Create a project key; its secret is returned exactly once, here. */
export function createProjectKey(
  projectId: string,
  input: CreateProjectApiKey,
): Promise<ApiKeyCreated> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/api-keys", {
      params: { path: { projectId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Revoke a project key; revocation is idempotent and keeps its metadata. */
export function revokeProjectKey(
  projectId: string,
  keyId: string,
): Promise<void> {
  return expectData((id) =>
    api.DELETE("/v1/projects/{projectId}/api-keys/{keyId}", {
      params: { path: { projectId, keyId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}

/** Every personal key of the reader, revoked ones included. */
export async function listPersonalKeys(): Promise<ApiKey[]> {
  const listed = await followPages((cursor) =>
    expectBody((id) =>
      api.GET("/v1/account/api-keys", {
        params: { query: { cursor } },
        headers: correlationHeader(id),
      }),
    ),
  );
  return listed.items;
}

/** Create a personal key; its secret is returned exactly once, here. */
export function createPersonalKey(
  input: CreatePersonalApiKey,
): Promise<ApiKeyCreated> {
  return expectBody((id) =>
    api.POST("/v1/account/api-keys", {
      params: { header: mutationHeaders() },
      headers: correlationHeader(id),
      body: input,
    }),
  );
}

/** Revoke a personal key of the reader. */
export function revokePersonalKey(keyId: string): Promise<void> {
  return expectData((id) =>
    api.DELETE("/v1/account/api-keys/{keyId}", {
      params: { path: { keyId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}
