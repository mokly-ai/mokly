import type { Middleware } from "openapi-fetch";

import { api } from "../api/client";

/**
 * The routes whose writes change the project list while a project's page is
 * open: a project, a workspace, a member's role, and a GitHub account.
 */
const listRoutes: ReadonlySet<string> = new Set([
  "/v1/projects/{projectId}",
  "/v1/workspaces/{workspaceId}",
  "/v1/workspaces/{workspaceId}/members/{memberId}",
  "/v1/github/installations/{installationId}",
]);

/**
 * Call `changed` after each successful write that changes the project list,
 * whichever screen sent it. It returns the call that stops this.
 */
export function onProjectListWrite(changed: () => void): () => void {
  const observer: Middleware = {
    onResponse({ request, response, schemaPath }) {
      if (request.method !== "GET" && response.ok && listRoutes.has(schemaPath))
        changed();
    },
  };
  api.use(observer);
  return () => api.eject(observer);
}
