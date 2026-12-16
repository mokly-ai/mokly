import { createContext, useContext } from "react";
import type { ReactNode } from "react";

import type { SessionAgent } from "../../data/agent-sessions";

import type { FootPlace } from "./state";

/**
 * The agent of the session that the Agent tab shows, Claude or Codex, which
 * every part of the tab that names the agent says: the log's replies, its
 * work and a failed turn, the composer's field, the line of a skipped login
 * and the no-login notice.
 */

/**
 * The agent of a draft's first message. Every start makes a Claude session,
 * because a member cannot pick the agent of a new session yet.
 */
export const draftAgent: SessionAgent = "claude";

/** The agent of the place under the log: its session's, or a draft's. */
export function placeAgent(place: FootPlace): SessionAgent {
  return place.kind === "session" ? place.session.agent : draftAgent;
}

/**
 * The log's agent. `SessionLog` names it for the parts of its turns, which
 * read it without each part handing it on.
 */
const LogAgentContext = createContext<SessionAgent>(draftAgent);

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
