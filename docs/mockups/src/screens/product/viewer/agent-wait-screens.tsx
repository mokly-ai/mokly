import type { Viewport } from "@mokly/mokly";

import { defaultBranch, publicProject } from "../../../fixtures/agent-session";
import { unnamedMember } from "../../../fixtures/product-states";

import { addressReader } from "./account-trigger";
import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage, endedStage, pausedStage } from "./agent-page";
import { mainBranch } from "./agent-screens";
import { DraftTabPanel } from "./agent-session-panels";
import { BranchDraftPanel } from "./agent-start-panels";
import { agentPath } from "./agent-tabs";
import {
  LimitPanel,
  LostPanel,
  NoLoginPanel,
  SignInPanel,
} from "./agent-wait-panels";
import type { SandboxRemoval } from "./agent-wait-panels";
import { StandalonePage } from "./standalone-page";

/**
 * The drawings of Cal's agent branch while its sandbox is paused, lost or
 * removed, of the readers whose next turn needs a login or a GitHub
 * sign-in, and of the bar of a reader with no GitHub account. Each is one
 * screen component that renders in both viewports.
 */

/**
 * The branch's sandbox paused: the stage shows
 * the branch's newest publication, which holds the pushed change.
 */
export function AgentPausedScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/paused";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={pausedStage}
      panel={<FinishedPanel viewport={viewport} screen={screen} />}
    />
  );
}

/**
 * Cal's message to the paused branch while the workspace's two running
 * sandboxes both run turns: the refusal over the composer, which keeps the
 * message.
 */
export function AgentPausedLimitScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/paused/limit";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={pausedStage}
      panel={<LimitPanel viewport={viewport} screen={screen} />}
    />
  );
}

/**
 * The drawing of the branch's sandbox after it ended: the stage shows the
 * branch's newest publication, and the log says why the sandbox ended and
 * what was lost.
 */
function endedPage(viewport: Viewport, removal?: SandboxRemoval) {
  const screen = agentPath + "/lost" + (removal ? "/" + removal : "");
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={endedStage}
      panel={
        <LostPanel viewport={viewport} screen={screen} removal={removal} />
      }
    />
  );
}

/** The branch's sandbox was lost. */
export function AgentLostScreen({ viewport }: { viewport: Viewport }) {
  return endedPage(viewport);
}

/** Mokly removed the paused sandbox 14 days after its pause. */
export function AgentRemovedIdleScreen({ viewport }: { viewport: Viewport }) {
  return endedPage(viewport, "idle");
}

/** Mokly removed the paused sandbox after GitHub reported a merge. */
export function AgentRemovedMergedScreen({ viewport }: { viewport: Viewport }) {
  return endedPage(viewport, "branch-merged");
}

/** Mokly removed the paused sandbox after GitHub reported a deletion. */
export function AgentRemovedDeletedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return endedPage(viewport, "branch-deleted");
}

/**
 * No login can run Cal's next turn, and his trial credit is used, on the
 * public project of a Free workspace.
 */
export function AgentNoLoginScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/no-login";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      project={publicProject}
      panel={<NoLoginPanel viewport={viewport} screen={screen} />}
    />
  );
}

/** Mokly cannot use Cal's GitHub token, so he signs in with GitHub again. */
export function AgentSignInScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/sign-in";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={<SignInPanel viewport={viewport} screen={screen} />}
    />
  );
}

/**
 * The same token in Alex's session, which Cal reads but does not run: the
 * notice stands over the line that names Alex.
 */
export function AgentSignInReaderScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/sign-in/reader";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <SignInPanel viewport={viewport} screen={screen} starter={false} />
      }
    />
  );
}

/**
 * The same token in a draft tab from the row's +: the sign-in notice takes
 * the composer's place, and the branch line offers no Open pull request.
 */
export function AgentDraftSignInScreen({ viewport }: { viewport: Viewport }) {
  const screen = agentPath + "/draft/sign-in";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <DraftTabPanel
          viewport={viewport}
          screen={screen}
          next={{ notice: { kind: "sign-in" } }}
          pullRequest="none"
        />
      }
    />
  );
}

/**
 * The same token on the default branch, which Mokly did not make: the
 * sign-in notice takes the place of the composer and of its line that the
 * first message starts a new branch.
 */
export function AgentSignInDefaultBranchScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/sign-in/default-branch"}
      stage={{ kind: "published", branch: mainBranch }}
      panel={
        <BranchDraftPanel
          viewport={viewport}
          branch={defaultBranch.name}
          notice={{ kind: "sign-in" }}
        />
      }
    />
  );
}

/**
 * The ready viewer of a member with no connected GitHub account: the bar
 * has no + beside the branch selector, and the right panel no Agent tab. A
 * member has the Comments tab.
 */
export function AgentNoGitHubScreen({ viewport }: { viewport: Viewport }) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={agentPath + "/no-github"}
      account={addressReader(unnamedMember.email, viewport === "mobile")}
      access="none"
      commentsTab
    />
  );
}
