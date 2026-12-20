import type { Viewport } from "@mokly/mokly";

import { defaultBranch, turn } from "../../../fixtures/agent-session";

import { attachmentsPath } from "./agent-attachment-screens";
import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import type { ShownBranch } from "./agent-page";
import {
  FailedPanel,
  StartingPanel,
  WorkingPanel,
} from "./agent-session-panels";
import { BranchDraftPanel } from "./agent-start-panels";
import { agentPath } from "./agent-tabs";

/**
 * The agents panel's canonical drawing and its states: Cal's agent branch
 * after a finished turn, the same branch started from `main`, the draft on a
 * branch that Mokly did not make, the start of the branch's sandbox, a
 * failed turn and a running one, the running turn while serve's newest
 * rebuild failed, the same branch with a changed file's diff open, and the
 * same branch on a phone with the tab's sheet closed. Each is one screen
 * component that renders in both viewports. `agent-diff-screens.tsx` draws
 * the diff's other answers.
 */

/** The default branch, with its publication on the stage, which no session edited. */
export const mainBranch: ShownBranch = {
  name: defaultBranch.name,
  sha: defaultBranch.sha,
  edited: false,
};

/**
 * The canonical drawing: Cal's agent branch with its two session tabs after
 * a turn that changed two files and pushed one commit, with Open pull
 * request, and its live screens on the stage. Its clip leads to the drawing
 * of the files that the device's file picker gave.
 */
export function AgentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={agentPath}
          under={{ kind: "composer", composer: { clip: attachmentsPath } }}
        />
      }
    />
  );
}

/**
 * The canonical branch had Cal started it from the default branch, `main`:
 * the count and action fit beside the name on the phone and wrap below
 * it in the narrower desktop panel.
 */
export function AgentFromMainScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/from-main";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          from={defaultBranch.name}
        />
      }
    />
  );
}

/**
 * The canonical branch with the first file's chip pressed: its diff shows
 * inline, under the turn, and a press on the chip closes it again.
 */
export function AgentDiffScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/diff";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          open={{ file: turn.files[0].name, answer: "lines" }}
        />
      }
    />
  );
}

/** The draft on the default branch, whose first message starts a branch. */
export function AgentEmptyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/empty"}
      stage={{ kind: "published", branch: mainBranch }}
      panel={
        <BranchDraftPanel viewport={viewport} branch={defaultBranch.name} />
      }
    />
  );
}

/**
 * The new branch's sandbox starts: its steps in the log, and the start
 * branch's screens dimmed on the stage under their note.
 */
export function AgentLoadingScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/loading";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "starting" }}
      panel={<StartingPanel viewport={viewport} screen={screen} />}
    />
  );
}

/** The first turn failed after its reads. */
export function AgentErrorScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/error";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: false }}
      panel={<FailedPanel viewport={viewport} screen={screen} />}
    />
  );
}

/** The first turn runs, before its edit reaches the live screens. */
export function AgentWorkingScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/working";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: false }}
      panel={<WorkingPanel viewport={viewport} screen={screen} />}
    />
  );
}

/**
 * The first turn runs, and serve's newest rebuild failed after its edit,
 * with no rebuild waiting or running: the stage's tag row says Build failed
 * in place of Live, the pill keeps Live, and the screens stay as the last
 * rebuild that worked left them, without the edit. The reader acts through
 * Claude, in the composer.
 */
export function AgentBuildFailedScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/build-failed";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: false, build: "failed" }}
      panel={<WorkingPanel viewport={viewport} screen={screen} />}
    />
  );
}

/**
 * The canonical branch on a phone with the tab's sheet closed: the dock
 * names the Agent tab, which opens the sheet on it again. A desktop keeps
 * the tab in the right panel.
 */
export function AgentClosedScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/closed";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel viewport={viewport} screen={screen} sheet="closed" />
      }
    />
  );
}
