import type { Viewport } from "@mokly/mokly";

import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { AgentPage, readBranch } from "./agent-page";
import {
  DraftTabPanel,
  HistoryPanel,
  ReaderPanel,
  ReviewerPanel,
  StoppedPanel,
} from "./agent-session-panels";
import { ReviewerBranchPanel } from "./agent-start-panels";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of the sessions of Cal's agent branch beside the canonical
 * one: a draft tab and its clip's popover, the session history, stopped
 * turns, another member's session and a reviewer's tab. Each is one screen
 * component that renders in both viewports. `agent-pull-request-screens.tsx`
 * draws the answers of Open pull request.
 */

/**
 * The drawing of a draft tab, and the drawings of its clip's popover and of
 * its open model menu.
 */
const draftPath = agentPath + "/draft";
const draftAttachPath = draftPath + "/attach";
const draftModelPath = draftPath + "/model";

/**
 * A draft tab from the row's +, Untitled, on the same branch and sandbox.
 * Its clip leads to the drawing of the clip's popover, and its model menu to
 * the drawing of the open menu.
 */
export function AgentDraftScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={draftPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={draftPath}
          next={{
            composer: {
              clip: { open: false, to: draftAttachPath },
              menu: { open: false, to: draftModelPath },
            },
          }}
        />
      }
    />
  );
}

/**
 * The same draft tab after a press on its clip: the popover over the clip
 * says "Coming soon", and the clip leads back to the draft tab at rest.
 */
export function AgentDraftAttachScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={draftAttachPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={draftAttachPath}
          next={{ composer: { clip: { open: true, to: draftPath } } }}
        />
      }
    />
  );
}

/**
 * The same draft tab after a press on its model menu: the menu over the
 * face lists the models, Opus, Sonnet and Haiku, then the efforts, Low to
 * Max, with the composer's choice, Opus at High, marked. The face leads back
 * to the draft tab at rest.
 */
export function AgentDraftModelScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={draftModelPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={draftModelPath}
          next={{ composer: { menu: { open: true, to: draftPath } } }}
        />
      }
    />
  );
}

/** The session history open, with Alex's hidden tab listed. */
export function AgentHistoryScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/history";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={<HistoryPanel viewport={viewport} screen={screen} />}
    />
  );
}

/** Cal stopped the first turn, and the composer is ready again. */
export function AgentStoppedScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/stopped";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: false }}
      panel={<StoppedPanel viewport={viewport} screen={screen} by="member" />}
    />
  );
}

/** Mokly stopped the first turn at the 2-hour limit, and the log says so. */
export function AgentStoppedLimitScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/stopped/time-limit";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: false }}
      panel={<StoppedPanel viewport={viewport} screen={screen} by="limit" />}
    />
  );
}

/** Cal follows Alex's session on his branch while its turn runs. */
export function AgentReaderScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/reader";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={<ReaderPanel viewport={viewport} screen={screen} />}
    />
  );
}

/** Sam, a reviewer, reads Cal's branch: no + and no composer. */
export function AgentReviewerScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/reviewer";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      account={namedReader(members[2])}
      access="read"
      panel={<ReviewerPanel viewport={viewport} screen={screen} />}
    />
  );
}

/** Sam reads a branch that Mokly did not make, which has no sessions. */
export function AgentReviewerBranchScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/reviewer/no-sessions"}
      stage={{ kind: "published", branch: readBranch }}
      account={namedReader(members[2])}
      access="read"
      panel={<ReviewerBranchPanel viewport={viewport} />}
    />
  );
}
