import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/viewer-canvas-cloud-menu.css";
import type { CloudState } from "../../../fixtures/cloud-machine";
import { sample } from "../../../fixtures/product";
import { useMockupRenderContext } from "../../../render-context";

import { MorePopover, MoreSheetRows } from "./account-menu";
import { FinishedPanel } from "./agent-branch-panel";
import { agentTab, pausedStage, stageSubject } from "./agent-page";
import type { AgentStage } from "./agent-page";
import { StartingPanel } from "./agent-session-panels";
import { agentPath } from "./agent-tabs";
import { ViewerChrome } from "./chrome";
import { CloudPopover, CloudStatus } from "./cloud-status";
import { cloudMachinePath, cloudStatusPath } from "./cloud-trigger";
import { ViewerPanelScreen } from "./panel-screen";

/** The stage of Cal's agent branch under each state of its machine. */
const stages = {
  running: { kind: "live", edited: true },
  starting: { kind: "starting" },
  paused: pausedStage,
} as const satisfies Record<CloudState, AgentStage>;

/** The drawing of the same branch with the status closed. */
const closedPaths = {
  running: agentPath,
  starting: agentPath + "/loading",
  paused: agentPath + "/paused",
} as const satisfies Record<CloudState, string>;

/**
 * The status of the branch's cloud machine, open over the ready viewer. A
 * desktop drawing draws both bars for the switch in `viewer-bar.css` to show
 * one, so it opens the popover under the full bar's cloud and More, which
 * starts with the same status, under the compact bar's More, each in a layer
 * that only its composition shows. A phone opens More as a bottom sheet over
 * the inert viewer, as the account menu's drawing does.
 */
function CloudMachineScreen({
  viewport,
  state,
}: {
  viewport: Viewport;
  state: CloudState;
}) {
  const { colorScheme } = useMockupRenderContext();
  const screen = cloudStatusPath(state);
  const stage = stages[state];
  const subject = stageSubject(stage, true);
  if (viewport === "mobile")
    return (
      <ViewerPanelScreen
        id={cloudMachinePath}
        state="default"
        viewport={viewport}
        title="More"
        close={closedPaths[state]}
        screen={screen}
        subject={subject}
      >
        <MoreSheetRows
          scheme={colorScheme}
          lead={<CloudStatus state={state} />}
        />
      </ViewerPanelScreen>
    );
  const Panel = state === "starting" ? StartingPanel : FinishedPanel;
  return (
    <div className="folio-root fo-viewer-screen" data-mkc-screen={screen}>
      <ViewerChrome
        viewport={viewport}
        heading={sample.project + " · " + subject.label}
        published
        publishedSubject={subject}
        agent={agentTab(
          stage,
          <Panel viewport={viewport} screen={closedPaths[state]} />,
        )}
      />
      <div className="fo-canvas-menu-layer fo-cloud-layer fo-full-bar-only">
        <CloudPopover state={state} />
      </div>
      <div className="fo-canvas-menu-layer fo-compact-bar-only">
        <MorePopover
          scheme={colorScheme}
          lead={<CloudStatus state={state} />}
        />
      </div>
    </div>
  );
}

/** The machine runs, so the stage shows the branch's live screens. */
export function ViewerCloudRunningScreen({ viewport }: { viewport: Viewport }) {
  return <CloudMachineScreen viewport={viewport} state="running" />;
}

/** The machine starts, and installs the branch's dependencies. */
export function ViewerCloudStartingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <CloudMachineScreen viewport={viewport} state="starting" />;
}

/** The machine is paused, so the stage shows the newest publication. */
export function ViewerCloudPausedScreen({ viewport }: { viewport: Viewport }) {
  return <CloudMachineScreen viewport={viewport} state="paused" />;
}
