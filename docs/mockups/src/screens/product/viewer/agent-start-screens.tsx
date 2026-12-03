import type { Viewport } from "@mokly/mokly";

import {
  forkPublication,
  publicProject,
} from "../../../fixtures/agent-session";
import { members } from "../../../fixtures/product";
import { forkPullRequest } from "../../../fixtures/publications";

import { namedReader } from "./account-trigger";
import { AgentPage } from "./agent-page";
import { FinishedPanel } from "./agent-session-panels";
import { ForkPanel, PlanPanel } from "./agent-start-panels";
import { LimitPanel, SpentPanel } from "./agent-wait-panels";
import { readyDetail } from "./pill";
import type { PublishedSubject } from "./published-slots";

/**
 * The starts that the plan or the branch refuses, and the credit notices of
 * a session on Mokly credits. Each is one screen component that renders in
 * both viewports.
 */

/** The folder of the agents panel's drawings. */
const agentPath = "product/viewer/standalone/agent";

/** The session's change, which the credit drawings show on the stage. */
const edited = { edited: true } as const;

/** Sam's pull request from a fork, with the publication its CI uploaded. */
const forkSubject: PublishedSubject = {
  label: forkPullRequest.number + " " + forkPullRequest.title,
  detail:
    forkPullRequest.author + " · " + readyDetail(forkPublication.published),
  sha: forkPublication.sha,
  kind: "pullRequest",
  github: true,
};

/** A private project on Free refuses the start; an owner opens Billing. */
export function AgentPlanScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/plan"}
      panel={<PlanPanel viewport={viewport} owner />}
    />
  );
}

/** The same refusal read by a member who is not an owner. */
export function AgentPlanReaderScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/plan/reader"}
      panel={<PlanPanel viewport={viewport} owner={false} />}
    />
  );
}

/** A pull request from a fork refuses the start, and offers the switcher. */
export function AgentForkScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/fork"}
      subject={forkSubject}
      panel={<ForkPanel viewport={viewport} />}
    />
  );
}

/** A turn ran on Mokly credits: the line says what is left this month. */
export function AgentCreditsScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits"}
      stage={edited}
      panel={<FinishedPanel viewport={viewport} credits="inUse" />}
    />
  );
}

/** The month's Mokly credits run low. */
export function AgentCreditsLowScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits/low"}
      stage={edited}
      panel={<FinishedPanel viewport={viewport} credits="low" />}
    />
  );
}

/**
 * A Free workspace used its session minutes for the month, on its public
 * project: the session pauses, so the stage keeps the publication until the
 * pool resets.
 */
export function AgentCreditsSpentScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits/spent"}
      project={publicProject}
      panel={<SpentPanel viewport={viewport} />}
    />
  );
}

/**
 * The same notice for Alex, an admin, who started the session and is not an
 * owner: no way to Team, and the sentence that asks an owner.
 */
export function AgentCreditsSpentReaderScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits/spent/reader"}
      project={publicProject}
      account={namedReader(members[1])}
      panel={<SpentPanel viewport={viewport} owner={false} />}
    />
  );
}

/** A Team workspace used its credits and runs on overage, up to its limit. */
export function AgentCreditsOverageScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits/overage"}
      stage={edited}
      panel={<FinishedPanel viewport={viewport} credits="overage" />}
    />
  );
}

/**
 * A Team workspace spent its Mokly credits and reached its overage limit:
 * with no login of the member's own or of the workspace's, the next turn has
 * nothing to run on, so the notice offers Connect Claude, and Cal, an
 * owner, also Open billing.
 */
export function AgentCreditsLimitScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits/limit"}
      stage={edited}
      panel={<LimitPanel viewport={viewport} />}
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
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits/limit/reader"}
      account={namedReader(members[1])}
      stage={edited}
      panel={<LimitPanel viewport={viewport} owner={false} />}
    />
  );
}

/**
 * On Free, a turn with no login runs on the member's own trial credit, on
 * the workspace's public project.
 */
export function AgentCreditsTrialScreen({ viewport }: { viewport: Viewport }) {
  return (
    <AgentPage
      viewport={viewport}
      screen={agentPath + "/credits/trial"}
      project={publicProject}
      stage={edited}
      panel={<FinishedPanel viewport={viewport} credits="trial" />}
    />
  );
}
