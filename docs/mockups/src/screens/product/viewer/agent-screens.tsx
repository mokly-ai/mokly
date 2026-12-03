import type { Viewport } from "@mokly/mokly";

import { picked, publicProject } from "../../../fixtures/agent-session";
import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { AgentPage } from "./agent-page";
import {
  FailedPanel,
  FinishedPanel,
  ReaderPanel,
  ReadyPanel,
  StoppedPanel,
  WorkingPanel,
} from "./agent-session-panels";
import { NoSessionPanel, ReviewerPanel } from "./agent-start-panels";
import { LostPanel, NoLoginPanel, StartingPanel } from "./agent-wait-panels";

/**
 * The agents panel's drawings of a session's life: the panel after a turn,
 * with no session, while the session starts, when a turn fails or runs, and
 * the states beside them. Each is one screen component that renders in both
 * viewports.
 */

/** The folder of the agents panel's drawings. */
const agentPath = "product/viewer/standalone/agent";

/**
 * The canonical drawing: Cal's session after a turn that changed two files,
 * with Publish ready and the session's screens on the stage.
 */
export function AgentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath}
      panel={<FinishedPanel viewport={viewport} />}
      stage={{ edited: true }}
    />
  );
}

/** No session on the branch: the start, and Alex's session to follow. */
export function AgentEmptyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/empty"}
      panel={<NoSessionPanel viewport={viewport} />}
    />
  );
}

/** The session starts, while the stage keeps the publication. */
export function AgentLoadingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/loading"}
      panel={<StartingPanel viewport={viewport} step="starting" />}
    />
  );
}

/** A turn that failed after its first step. */
export function AgentErrorScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/error"}
      panel={<FailedPanel viewport={viewport} />}
      stage={{ edited: false }}
    />
  );
}

/** A turn that runs, with its streamed reply and its steps. */
export function AgentWorkingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/working"}
      panel={<WorkingPanel viewport={viewport} />}
      stage={{ edited: false }}
    />
  );
}

/** The session installs its dependencies before its screens open. */
export function AgentInstallingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/installing"}
      panel={<StartingPanel viewport={viewport} step="installing" />}
    />
  );
}

/** The session is ready for its first message, its screens on the stage. */
export function AgentReadyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/ready"}
      panel={<ReadyPanel viewport={viewport} />}
      stage={{ edited: false }}
    />
  );
}

/**
 * Cal pressed Pick in the Agent tab: the composer says to pick an element on
 * a frame, with Cancel, and the desktop canvas is zoomed in on the frame.
 */
export function AgentPickingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/ready/picking"}
      panel={<ReadyPanel viewport={viewport} picking />}
      stage={{ edited: false, picking: true }}
    />
  );
}

/**
 * The same session with the phone's sheet closed: the dock names the Agent
 * tab, which opens the sheet on it again. A desktop keeps the tab in the
 * right panel.
 */
export function AgentReadyClosedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/ready/closed"}
      panel={<ReadyPanel viewport={viewport} sheet="closed" />}
      stage={{ edited: false }}
    />
  );
}

/** Cal picked the hero's button: it is selected on the stage and in the composer. */
export function AgentPickedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/ready/picked"}
      panel={<ReadyPanel viewport={viewport} picked={picked.component} />}
      stage={{ edited: false, picked }}
    />
  );
}

/** Cal stopped the turn: the reply as far as it went. */
export function AgentStoppedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/stopped"}
      panel={<StoppedPanel viewport={viewport} />}
      stage={{ edited: false }}
    />
  );
}

/** The session's sandbox was lost, and the stage keeps the publication. */
export function AgentLostScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/lost"}
      panel={<LostPanel viewport={viewport} />}
    />
  );
}

/**
 * No login can run the next turn, and the trial credit is used. A Free
 * workspace runs sessions on its public project only.
 */
export function AgentNoLoginScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/no-login"}
      project={publicProject}
      panel={<NoLoginPanel viewport={viewport} />}
      stage={{ edited: false }}
    />
  );
}

/** Cal follows Alex's session, which only Alex can steer. */
export function AgentReaderScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/reader"}
      panel={<ReaderPanel viewport={viewport} />}
      stage={{ edited: false }}
    />
  );
}

/** Sam reviews: the panel offers Alex's session to follow and starts none. */
export function AgentReviewerScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/reviewer"}
      account={namedReader(members[2])}
      panel={<ReviewerPanel viewport={viewport} />}
    />
  );
}
