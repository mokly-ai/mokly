import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { LoginAgent } from "../../../fixtures/agent-logins";
import { agentName } from "../../../fixtures/agent-session";

/**
 * The agent of the session that the Agent tab shows, which every part of the
 * tab that names the agent reads: the log's replies and work, a failed turn,
 * the composer's field, the line of a skipped login and the no-login notice.
 * A drawing names it once, where it draws the tab, and every other drawing
 * shows a Claude session.
 */
const SessionAgentContext = createContext<LoginAgent>(agentName);

/** The parts under it draw a session of this agent. */
export function SessionAgent({
  agent,
  children,
}: {
  agent: LoginAgent;
  children: ReactNode;
}) {
  return (
    <SessionAgentContext.Provider value={agent}>
      {children}
    </SessionAgentContext.Provider>
  );
}

/** The agent of the session that the Agent tab shows. */
export function useSessionAgent(): LoginAgent {
  return useContext(SessionAgentContext);
}
