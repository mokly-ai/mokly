import type { Viewport } from "@mokly/mokly";

import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { EndedPanel, UpdatePanel } from "./agent-end-panels";
import { AgentPage } from "./agent-page";
import { StoppedPanel } from "./agent-session-panels";
import { RunningLimitPanel } from "./agent-start-panels";

/**
 * The drawings of a session's end, of its update onto a moved branch, of a
 * turn that reached the time limit, and of the start that the limit of two
 * running sessions refuses. Each is one screen component that renders in
 * both viewports.
 */

/** The folder of the agents panel's drawings. */
const agentPath = "product/viewer/standalone/agent";

/**
 * Cal ended his session. Its screens went with its sandbox, so the stage
 * shows the publication again, while the log keeps the change and Publish
 * still commits it.
 */
export function AgentEndedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/ended"}
      panel={<EndedPanel viewport={viewport} />}
    />
  );
}

/** The session ended after 30 minutes with no turn and no one in its panel. */
export function AgentEndedIdleScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/ended/idle"}
      panel={<EndedPanel viewport={viewport} by="idle" />}
    />
  );
}

/** Alex reads the end of his session, which Cal ended as an owner. */
export function AgentEndedOwnerScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/ended/owner"}
      account={namedReader(members[1])}
      panel={<EndedPanel viewport={viewport} by="owner" />}
    />
  );
}

/**
 * Update session ran as a turn: the agent moved the change onto the
 * branch's new commit and resolved the overlap, so Publish is ready again.
 */
export function AgentUpdateScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/update"}
      stage={{ edited: true }}
      panel={<UpdatePanel viewport={viewport} />}
    />
  );
}

/** The update's turn runs, with Stop in Send's place. */
export function AgentUpdateRunningScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/update/running"}
      stage={{ edited: true }}
      panel={<UpdatePanel viewport={viewport} running />}
    />
  );
}

/** Mokly stopped a turn at the 2-hour limit, and the log says so. */
export function AgentStoppedLimitScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/stopped/time-limit"}
      panel={<StoppedPanel viewport={viewport} by="limit" />}
      stage={{ edited: false }}
    />
  );
}

/** The workspace runs two sessions, so the start is refused. */
export function AgentRunningLimitScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/running-limit"}
      panel={<RunningLimitPanel viewport={viewport} />}
    />
  );
}
