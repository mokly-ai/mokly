import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type { components, operations } from "../api/generated/schema";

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
