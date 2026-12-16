import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { Every } from "../../api/data-checks";
import type { SessionAgent } from "../../data/agent-sessions";

/**
 * The agent of the session that the Agent tab shows, Claude or Codex, which
 * every part of the tab that names the agent says: the log's replies, its
 * work and a failed turn, the composer's field, the line of a skipped login
 * and the no-login notice.
 */

const agentList = ["claude", "codex"] as const;

/** Every agent of a session, in the order that lists and groups show them. */
export const sessionAgents: Every<SessionAgent, typeof agentList> = agentList;

/**
 * The agent of a draft whose choice the model list cannot name, because the
 * list is not read: Claude, the agent of the composer before the list.
 */
export const fallbackAgent: SessionAgent = "claude";

/**
 * The log's agent. `SessionLog` names it for the parts of its turns, which
 * read it without each part handing it on.
 */
const LogAgentContext = createContext<SessionAgent>(fallbackAgent);

/** The parts under it draw the log of a session of this agent. */
export function LogAgent({
  agent,
  children,
}: {
  agent: SessionAgent;
  children: ReactNode;
}) {
  return (
    <LogAgentContext.Provider value={agent}>
      {children}
    </LogAgentContext.Provider>
  );
}

/** The agent of the session whose log draws the caller. */
export function useLogAgent(): SessionAgent {
  return useContext(LogAgentContext);
}
