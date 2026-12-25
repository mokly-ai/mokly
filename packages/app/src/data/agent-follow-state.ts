import { asApiError, unexpectedError } from "../api/errors";

import type {
  AgentBranch,
  AgentBranchCreated,
  AgentBranchPullRequest,
} from "./agent-branches";
import type { AgentSession, AgentSessionEvent } from "./agent-sessions";
import type { Resource } from "./use-resource";

export type AgentTab =
  { kind: "closed" } | { kind: "open"; sessionId?: string };

export interface AgentFollowState {
  branchId?: string;
  /** A ready null means the shown name has no agent branch. */
  branch: Resource<AgentBranch | null>;
  /** All sessions, newest first, including the reader's hidden tabs. */
  sessions: Resource<readonly AgentSession[]>;
  events?: {
    sessionId: string;
    state: Resource<readonly AgentSessionEvent[]>;
  };
  /**
   * The session whose log a read brought up to date since the tab shows it. A
   * log that shows again keeps its old events until that read ends.
   */
  caughtUp?: string;
}

export type AgentFollowWrite =
  | { kind: "start"; answer: AgentBranchCreated }
  | { kind: "session"; session: AgentSession }
  | { kind: "message"; sessionId: string; event: AgentSessionEvent }
  | { kind: "stop"; sessionId: string }
  | {
      kind: "pull-request";
      branchId: string;
      pullRequest: AgentBranchPullRequest;
    }
  | { kind: "hidden"; sessionId: string; hidden: boolean };

export function initialAgentFollowState(
  projectId: string,
  branchName: string,
  initial: AgentBranchCreated | undefined,
): AgentFollowState {
  if (
    initial?.branch.projectId === projectId &&
    initial.branch.name === branchName
  ) {
    return {
      branchId: initial.branch.id,
      branch: { status: "ready", value: initial.branch },
      sessions: { status: "ready", value: [initial.session] },
    };
  }
  return { branch: { status: "loading" }, sessions: { status: "loading" } };
}

export function selectedAgentSession(tab: AgentTab): string | undefined {
  return tab.kind === "open" ? tab.sessionId : undefined;
}

export function agentReadError<T>(
  held: Resource<T>,
  caught: unknown,
): Resource<T> {
  if (held.status === "ready") return held;
  return { status: "error", error: asApiError(caught) ?? unexpectedError() };
}

export function withNewAgentSession(
  sessions: AgentFollowState["sessions"],
  answer: AgentSession,
): AgentFollowState["sessions"] {
  const held = sessions.status === "ready" ? sessions.value : [];
  if (held.some((session) => session.id === answer.id)) return sessions;
  return { status: "ready", value: [answer, ...held] };
}

export function withUpdatedAgentSession(
  sessions: AgentFollowState["sessions"],
  sessionId: string,
  update: (session: AgentSession) => AgentSession,
): AgentFollowState["sessions"] {
  if (sessions.status !== "ready") return sessions;
  return {
    status: "ready",
    value: sessions.value.map((session) =>
      session.id === sessionId ? update(session) : session,
    ),
  };
}
