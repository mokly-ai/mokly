import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type { components, operations } from "../api/generated/schema";
import type { ScreenGrant } from "../api/types";

import type { AgentDiscovery } from "./agent-discovery";
import type { listAgentSessions } from "./agent-sessions";
import { followPages } from "./publications";
import type { Page, PagedItems } from "./publications";

type Schemas = components["schemas"];
export type AgentBranch = Schemas["AgentBranch"];
export type AgentBranchCreated = Schemas["AgentBranchCreated"];
export type AgentBranchPullRequest = Schemas["AgentBranchPullRequest"];
export type StartBranchesQuery = NonNullable<
  operations["listStartBranches"]["parameters"]["query"]
>;

export function createAgentBranch(
  projectId: string,
  body: Schemas["CreateAgentBranch"],
): Promise<AgentBranchCreated> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/agent-branches", {
      params: { path: { projectId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}

/** One page of the project's agent branches, newest first. */
export function listAgentBranches(
  projectId: string,
  cursor?: string,
): Promise<Page<AgentBranch>> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/agent-branches", {
      params: { path: { projectId }, query: { cursor } },
      headers: correlationHeader(id),
    }),
  );
}

/**
 * Every agent branch of the project, to the last page or to the cap. It takes
 * the leave that only a deployment with branch sandboxes gives.
 */
export function everyAgentBranch(
  _discovery: AgentDiscovery,
  projectId: string,
): Promise<PagedItems<AgentBranch>> {
  return followPages((cursor) => listAgentBranches(projectId, cursor));
}

export function getAgentBranch(
  projectId: string,
  branchId: string,
): Promise<AgentBranch> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/agent-branches/{branchId}", {
      params: { path: { projectId, branchId } },
      headers: correlationHeader(id),
    }),
  );
}

export function openAgentBranchPullRequest(
  projectId: string,
  branchId: string,
): Promise<AgentBranchPullRequest> {
  return expectBody((id) =>
    api.POST(
      "/v1/projects/{projectId}/agent-branches/{branchId}/pull-request",
      {
        params: { path: { projectId, branchId }, header: mutationHeaders() },
        headers: correlationHeader(id),
      },
    ),
  );
}

export function reportAgentBranchReader(
  projectId: string,
  branchId: string,
): Promise<void> {
  return expectData((id) =>
    api.POST("/v1/projects/{projectId}/agent-branches/{branchId}/reader", {
      params: { path: { projectId, branchId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}

export function suggestAgentBranchName(
  projectId: string,
): Promise<Schemas["AgentBranchNameSuggestion"]> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/agent-branches/name-suggestion", {
      params: { path: { projectId } },
      headers: correlationHeader(id),
    }),
  );
}

export function listStartBranches(
  projectId: string,
  query?: StartBranchesQuery,
): Promise<Schemas["Page_StartBranch"]> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/start-branches", {
      params: { path: { projectId }, query },
      headers: correlationHeader(id),
    }),
  );
}

export function issueScreenGrant(
  projectId: string,
  branchId: string,
  signal?: AbortSignal,
): Promise<ScreenGrant> {
  return expectBody((id) =>
    api.POST(
      "/v1/projects/{projectId}/agent-branches/{branchId}/screen-grants",
      {
        params: {
          path: { projectId, branchId },
          header: mutationHeaders(),
        },
        headers: correlationHeader(id),
        signal,
      },
    ),
  );
}

export interface AgentBranchReads {
  listAgentSessions: typeof listAgentSessions;
  getAgentBranch: typeof getAgentBranch;
}

/**
 * The agent branch of this name, which the session list of the name finds,
 * or none. It takes the leave that only a deployment with branch sandboxes
 * gives.
 */
export async function readAgentBranchByName(
  _discovery: AgentDiscovery,
  projectId: string,
  name: string,
  reads: AgentBranchReads,
): Promise<AgentBranch | undefined> {
  let branchId: string | undefined;
  try {
    const sessions = await reads.listAgentSessions(projectId, name);
    branchId = sessions.items[0]?.agentBranchId;
  } catch {
    return undefined;
  }
  return branchId === undefined
    ? undefined
    : reads.getAgentBranch(projectId, branchId);
}
