import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import type {
  AgentLogin,
  LoginAgent,
  SetAgentLogin,
  SetWorkspaceAgentLogin,
} from "../api/types";

/**
 * The agent logins of the reader and of a workspace. A read gives each login's
 * agent, kind and state, never its secret. An owner holds at most one login
 * for each agent, so one page holds every login of an owner.
 *
 * A deployment without the key that seals logins answers every one of these
 * with `operation-unavailable`, and the panes say that logins open soon.
 */

/** The reader's own logins. */
export async function listAccountAgentLogins(): Promise<AgentLogin[]> {
  const page = await expectBody((id) =>
    api.GET("/v1/account/agent-logins", { headers: correlationHeader(id) }),
  );
  return page.items;
}

/** Connect the reader's own login for one agent, or replace the one it has. */
export function setAccountAgentLogin(
  agent: LoginAgent,
  login: SetAgentLogin,
): Promise<AgentLogin> {
  return expectBody((id) =>
    api.PUT("/v1/account/agent-logins/{agent}", {
      params: { path: { agent }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body: login,
    }),
  );
}

/** Remove the reader's own login for one agent; removing none is no error. */
export function removeAccountAgentLogin(agent: LoginAgent): Promise<void> {
  return expectData((id) =>
    api.DELETE("/v1/account/agent-logins/{agent}", {
      params: { path: { agent }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}

/** A workspace's logins, which every member of it reads. */
export async function listWorkspaceAgentLogins(
  workspaceId: string,
): Promise<AgentLogin[]> {
  const page = await expectBody((id) =>
    api.GET("/v1/workspaces/{workspaceId}/agent-logins", {
      params: { path: { workspaceId } },
      headers: correlationHeader(id),
    }),
  );
  return page.items;
}

/**
 * Connect a workspace's login for one agent, or replace the one it has. Owners
 * and admins write it; everyone else is refused with `permission-denied`.
 */
export function setWorkspaceAgentLogin(
  workspaceId: string,
  agent: LoginAgent,
  login: SetWorkspaceAgentLogin,
): Promise<AgentLogin> {
  return expectBody((id) =>
    api.PUT("/v1/workspaces/{workspaceId}/agent-logins/{agent}", {
      params: { path: { workspaceId, agent }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body: login,
    }),
  );
}

/** Remove a workspace's login for one agent, as an owner or an admin. */
export function removeWorkspaceAgentLogin(
  workspaceId: string,
  agent: LoginAgent,
): Promise<void> {
  return expectData((id) =>
    api.DELETE("/v1/workspaces/{workspaceId}/agent-logins/{agent}", {
      params: { path: { workspaceId, agent }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}
