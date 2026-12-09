import {
  api,
  correlationHeader,
  expectBody,
  mutationHeaders,
} from "../api/client";
import { asApiError } from "../api/errors";
import type { AgentBranch, AgentSessionPage, ScreenGrant } from "../api/types";

export function listAgentSessions(
  projectId: string,
  branch: string,
): Promise<AgentSessionPage> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/agent-sessions", {
      params: { path: { projectId }, query: { branch } },
      headers: correlationHeader(id),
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

export async function readAgentBranchByName(
  projectId: string,
  name: string,
  reads: AgentBranchReads,
): Promise<AgentBranch | undefined> {
  const sessions = await reads
    .listAgentSessions(projectId, name)
    .catch((caught: unknown) => {
      if (asApiError(caught)?.reason === "not-found") return undefined;
      throw caught;
    });
  const first = sessions?.items[0];
  return first && reads.getAgentBranch(projectId, first.agentBranchId);
}
