import type { AgentLogin } from "../../api/types";
import type { AgentFollowState } from "../../data/agent-follow-state";
import {
  listAccountAgentLogins,
  listWorkspaceAgentLogins,
} from "../../data/agent-logins";
import { readQuery } from "../../navigation/query";
import type { SurfaceId } from "../../settings/panes";

import type { AgentView } from "./state";

/**
 * The line of a skipped login over the reader's composer, as
 * `agent-logins.md` ("Login Order") gives it: whose refused login the next
 * turn skips, the reader's own or the workspace's.
 */
export type SkippedLogin = "personal" | "workspace";

/** The Claude login of one list, if the owner has one. */
function claude(logins: readonly AgentLogin[]): AgentLogin | undefined {
  return logins.find((login) => login.agent === "claude");
}

/**
 * The line that the logins give: the reader's own Claude login while Mokly
 * marks it refused, or, for a reader with no login of their own, the
 * workspace's while Mokly marks it refused. A ready login of the reader's
 * own gives no line, because the next turn runs on it.
 */
export function skippedLogin(logins: {
  personal: readonly AgentLogin[];
  workspace: readonly AgentLogin[];
}): SkippedLogin | undefined {
  const own = claude(logins.personal);
  if (own) return own.state === "refused" ? "personal" : undefined;
  return claude(logins.workspace)?.state === "refused"
    ? "workspace"
    : undefined;
}

/**
 * Read the reader's own logins and the workspace's, which every member
 * reads. A read of the workspace's that the API refuses, such as for a
 * project guest outside the workspace, reads as no workspace login, so the
 * line never says more than the reader's own logins give. A read of the
 * reader's own that fails fails the read, which shows no line.
 */
export async function readSkippedLogin(
  workspaceId: string,
): Promise<SkippedLogin | undefined> {
  const [personal, workspace] = await Promise.all([
    listAccountAgentLogins(),
    listWorkspaceAgentLogins(workspaceId).catch((): AgentLogin[] => []),
  ]);
  return skippedLogin({ personal, workspace });
}

/** The panes whose close may have replaced or removed a refused login. */
const agentPanes: readonly SurfaceId[] = ["agents", "workspace-agents"];

/** Whether the address opens the reader's or the workspace's Agents pane. */
export function agentsPaneOpen(search: string): boolean {
  const pane = readQuery(search).settings;
  return agentPanes.some((id) => id === pane);
}

/**
 * The newest failed turn of the reader's own session that the tab shows, by
 * the sequence of its end, or nothing. A new one is a turn that can have
 * marked the login that it ran on.
 */
export function ownFailedTurn(
  view: AgentView | undefined,
  follow: AgentFollowState | undefined,
  readerId: string | undefined,
): number | undefined {
  if (view?.kind !== "agent-branch") return undefined;
  const shown = view.current;
  if (!shown || !("session" in shown)) return undefined;
  if (shown.session.starter.id !== readerId) return undefined;
  const events = follow?.events;
  if (events?.sessionId !== shown.session.id) return undefined;
  if (events.state.status !== "ready") return undefined;
  return events.state.value.findLast(
    (event) =>
      event.kind === "turn-end" &&
      event.thread === null &&
      event.state === "failed",
  )?.sequence;
}
