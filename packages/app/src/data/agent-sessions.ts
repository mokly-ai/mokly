import {
  api,
  correlationHeader,
  expectBody,
  expectData,
  mutationHeaders,
} from "../api/client";
import { unexpectedError } from "../api/errors";
import type { components, operations } from "../api/generated/schema";

type Schemas = components["schemas"];
export type AgentSession = Schemas["AgentSession"];
export type AgentSessionEvent = Schemas["AgentSessionEvent"];
/** The model and the effort that a message carries from the composer. */
export type AgentModel = Schemas["AgentModel"];
export type AgentEffort = Schemas["AgentEffort"];
/** The parts of a turn's events that the log draws. */
export type AgentToolKind = Schemas["AgentSessionToolKind"];
export type AgentToolState = Schemas["AgentSessionToolState"];
export type AgentTurnState = Schemas["AgentSessionTurnState"];
export type AgentTurnCause = Schemas["AgentSessionTurnCause"];
export type AgentTurnError = Schemas["AgentSessionTurnError"];
export type AgentTurnFile = Schemas["AgentSessionTurnFile"];
export type AgentSessionPage = Schemas["Page_AgentSession"];
export type AgentEventPage = Schemas["Page_AgentSessionEvent"];
export type AgentSessionQuery = Omit<
  operations["listAgentSessions"]["parameters"]["query"],
  "branch"
>;
export type AgentEventQuery = NonNullable<
  operations["listAgentSessionEvents"]["parameters"]["query"]
>;

export function createAgentBranchSession(
  projectId: string,
  branchId: string,
  body: Schemas["CreateAgentBranchSession"],
): Promise<AgentSession> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/agent-branches/{branchId}/sessions", {
      params: { path: { projectId, branchId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}

export function listAgentSessions(
  projectId: string,
  branch: string,
  query?: AgentSessionQuery,
): Promise<AgentSessionPage> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/agent-sessions", {
      params: { path: { projectId }, query: { ...query, branch } },
      headers: correlationHeader(id),
    }),
  );
}

/** Read a complete session list in the order the API gives it. */
export async function readAgentSessionList(
  load: (cursor?: string) => Promise<AgentSessionPage>,
  current: () => boolean,
  first?: AgentSessionPage,
): Promise<AgentSession[] | undefined> {
  const sessions: AgentSession[] = [];
  let page = first ?? (await load());
  while (current()) {
    sessions.push(...page.items);
    if (page.nextCursor === null) return sessions;
    const cursor = page.nextCursor;
    page = await load(cursor);
    if (page.nextCursor === cursor) throw unexpectedError();
  }
}

export function getAgentSession(
  projectId: string,
  sessionId: string,
): Promise<AgentSession> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/agent-sessions/{sessionId}", {
      params: { path: { projectId, sessionId } },
      headers: correlationHeader(id),
    }),
  );
}

/** The API returns the events as stored, including kinds a newer server added. */
export function listAgentSessionEvents(
  projectId: string,
  sessionId: string,
  query?: AgentEventQuery,
): Promise<AgentEventPage> {
  return expectBody((id) =>
    api.GET("/v1/projects/{projectId}/agent-sessions/{sessionId}/events", {
      params: { path: { projectId, sessionId }, query },
      headers: correlationHeader(id),
    }),
  );
}

export function sendAgentSessionMessage(
  projectId: string,
  sessionId: string,
  body: Schemas["SendAgentSessionMessage"],
): Promise<AgentSessionEvent> {
  return expectBody((id) =>
    api.POST("/v1/projects/{projectId}/agent-sessions/{sessionId}/messages", {
      params: { path: { projectId, sessionId }, header: mutationHeaders() },
      headers: correlationHeader(id),
      body,
    }),
  );
}

export function stopAgentSessionTurn(
  projectId: string,
  sessionId: string,
): Promise<void> {
  return expectData((id) =>
    api.POST("/v1/projects/{projectId}/agent-sessions/{sessionId}/stop", {
      params: { path: { projectId, sessionId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}

export function hideAgentSessionTab(
  projectId: string,
  sessionId: string,
): Promise<void> {
  return expectData((id) =>
    api.PUT("/v1/projects/{projectId}/agent-sessions/{sessionId}/hidden", {
      params: { path: { projectId, sessionId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}

export function showAgentSessionTab(
  projectId: string,
  sessionId: string,
): Promise<void> {
  return expectData((id) =>
    api.DELETE("/v1/projects/{projectId}/agent-sessions/{sessionId}/hidden", {
      params: { path: { projectId, sessionId }, header: mutationHeaders() },
      headers: correlationHeader(id),
    }),
  ).then(() => undefined);
}
