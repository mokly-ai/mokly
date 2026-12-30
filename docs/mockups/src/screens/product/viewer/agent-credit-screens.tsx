import type { Viewport } from "@mokly/mokly";

import { publicProject } from "../../../fixtures/agent-session";
import { members } from "../../../fixtures/product";

import { namedReader } from "./account-trigger";
import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage, pausedStage, readBranch } from "./agent-page";
import { PlanPanel } from "./agent-start-panels";
import { agentPath } from "./agent-tabs";
import { CreditLimitPanel, SpentPanel } from "./agent-wait-panels";

/**
 * The plan's refusal of a private project on Free, and the credit notices of
 * a branch whose turns run on Mokly credits. Each is one screen component
 * that renders in both viewports.
 */

/** The folder of the credit drawings. */
const creditsPath = agentPath + "/credits";

/**
 * A private project on Free starts no branch: the panel has no +, and the
 * Agent tab shows the Team card, whose owner's Upgrade starts Checkout.
 */
export function AgentPlanScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/plan"}
      stage={{ kind: "published", branch: readBranch }}
      access="read"
      panel={<PlanPanel viewport={viewport} owner />}
    />
  );
}

/** The same card read by a member who is not an owner. */
export function AgentPlanReaderScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/plan/reader"}
      stage={{ kind: "published", branch: readBranch }}
      account={namedReader(members[1])}
      access="read"
      panel={<PlanPanel viewport={viewport} owner={false} />}
    />
  );
}

/** A turn ran on Mokly credits: the line says what is left until renewal. */
export function AgentCreditsScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={creditsPath}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={creditsPath}
          under={{ kind: "composer", credits: "inUse" }}
        />
      }
    />
  );
}

/** The period's Mokly credits run low. */
export function AgentCreditsLowScreen({ viewport }: { viewport: Viewport }) {
  const screen = creditsPath + "/low";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          under={{ kind: "composer", credits: "low" }}
        />
      }
    />
  );
}

/** A Team workspace used its credits and runs on overage, up to its limit. */
export function AgentCreditsOverageScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = creditsPath + "/overage";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          under={{ kind: "composer", credits: "overage" }}
        />
      }
    />
  );
}

/**
 * Cal's turn ran on Mokly credits, and the Team workspace has since used up
 * its Mokly credits and its overage room: the line says until when, in the
 * warning ink, and the composer stays. A message that no login can run gets
 * the notice of `credits/limit` from its refusal.
 */
export function AgentCreditsUsedUpScreen({ viewport }: { viewport: Viewport }) {
  const screen = creditsPath + "/used-up";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          under={{ kind: "composer", credits: "usedUp" }}
        />
      }
    />
  );
}

/** On Free, a turn with no login runs on Cal's own trial credit. */
export function AgentCreditsTrialScreen({ viewport }: { viewport: Viewport }) {
  const screen = creditsPath + "/trial";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      project={publicProject}
      panel={
        <FinishedPanel
          viewport={viewport}
          screen={screen}
          under={{ kind: "composer", credits: "trial" }}
        />
      }
    />
  );
}

/**
 * A Free workspace used its session minutes for the month, on its public
 * project: the sandbox pauses, so the stage shows the branch's newest
 * publication until the pool resets.
 */
export function AgentCreditsSpentScreen({ viewport }: { viewport: Viewport }) {
  const screen = creditsPath + "/spent";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={pausedStage}
      project={publicProject}
      panel={<SpentPanel viewport={viewport} screen={screen} plan="free" />}
    />
  );
}

/**
 * The same notice for Alex, an admin who started the session and is not an
 * owner: no way to Team, and the sentence that asks an owner.
 */
export function AgentCreditsSpentReaderScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = creditsPath + "/spent/reader";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={pausedStage}
      project={publicProject}
      account={namedReader(members[1])}
      panel={
        <SpentPanel
          viewport={viewport}
          screen={screen}
          plan="free"
          owner={false}
        />
      }
    />
  );
}

/**
 * A Team workspace spent its Mokly credits and reached its overage limit:
 * the notice offers Connect Claude, and Cal, an owner, also Open billing.
 */
export function AgentCreditsLimitScreen({ viewport }: { viewport: Viewport }) {
  const screen = creditsPath + "/limit";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={<CreditLimitPanel viewport={viewport} screen={screen} />}
    />
  );
}

/**
 * The same notice for Alex, an admin who started the session and is not an
 * owner: Connect Claude alone.
 */
export function AgentCreditsLimitReaderScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  const screen = creditsPath + "/limit/reader";
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      account={namedReader(members[1])}
      panel={
        <CreditLimitPanel viewport={viewport} screen={screen} owner={false} />
      }
    />
  );
}
