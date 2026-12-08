import type { Viewport } from "@mokly/mokly";

import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { FinishedPanel } from "./agent-branch-panel";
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
 * one: a draft tab and its clip's popover, the session history, the opened
 * pull request, stopped turns, another member's session and a reviewer's
 * tab. Each is one screen component that renders in both viewports.
 */

/** The drawing of a draft tab, and the drawing of its clip's popover. */
const draftPath = agentPath + "/draft";
const draftAttachPath = draftPath + "/attach";

/**
 * A draft tab from the row's +, Untitled, on the same branch and sandbox.
 * Its clip leads to the drawing of the clip's popover.
 */
export function AgentDraftScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={draftPath}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={draftPath}
          next={{ clip: { open: false, to: draftAttachPath } }}
        />
      }
      edited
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
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={draftAttachPath}
          next={{ clip: { open: true, to: draftPath } }}
        />
      }
      edited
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
      panel={<HistoryPanel viewport={viewport} screen={screen} />}
      edited
    />
  );
}

/** Open pull request opened the branch's pull request, which the line links. */
export function AgentPullRequestScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/pull-request";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          pullRequest="opened"
        />
      }
      edited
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
      panel={<ReaderPanel viewport={viewport} screen={screen} />}
      edited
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
      account={namedReader(members[2])}
      access="read"
      panel={<ReviewerPanel viewport={viewport} screen={screen} />}
      edited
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
      account={namedReader(members[2])}
      access="read"
      branch={readBranch}
      panel={<ReviewerBranchPanel viewport={viewport} />}
    />
  );
}
