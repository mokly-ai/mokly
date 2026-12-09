import type { Viewport } from "@mokly/mokly";

import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import type { PullRequestRefusal } from "./agent-pull-request";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of Open pull request on Cal's agent branch after the route
 * answers: the link to the pull request that the press opened or found, and
 * the line of each refusal under the branch line. Each is one screen
 * component that renders in both viewports.
 */

/** The drawing of the pull request's link, whose variants draw the refusals. */
const pullRequestPath = agentPath + "/pull-request";

/**
 * The canonical finished branch with the head that the route's answer left:
 * the link in place of Open pull request, or Open pull request with the
 * line of a refusal under the branch line.
 */
function PullRequestPage({
  viewport,
  screen,
  refusal,
}: {
  viewport: Viewport;
  screen: string;
  refusal?: PullRequestRefusal;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      panel={
        refusal === undefined ? (
          <FinishedPanel
            viewport={viewport}
            screen={screen}
            pullRequest="opened"
          />
        ) : (
          <FinishedPanel
            viewport={viewport}
            screen={screen}
            refusal={refusal}
          />
        )
      }
      edited
    />
  );
}

/**
 * Open pull request opened the branch's pull request, or found the one that
 * is open, and the branch line links it in its place.
 */
export function AgentPullRequestScreen({ viewport }: { viewport: Viewport }) {
  return <PullRequestPage viewport={viewport} screen={pullRequestPath} />;
}

/** GitHub refused Cal's GitHub token, so the line asks for a new sign-in. */
export function AgentPullRequestSignInScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      screen={pullRequestPath + "/sign-in"}
      refusal="github-sign-in-required"
    />
  );
}

/** The branch has no commit on GitHub that its base lacks. */
export function AgentPullRequestNoCommitsScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      screen={pullRequestPath + "/no-commits"}
      refusal="pull-request-no-commits"
    />
  );
}

/** GitHub no longer has the start branch, the pull request's base. */
export function AgentPullRequestStartBranchScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      screen={pullRequestPath + "/start-branch-missing"}
      refusal="start-branch-missing"
    />
  );
}

/** GitHub refused Cal's account on the repository. */
export function AgentPullRequestNoAccessScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      screen={pullRequestPath + "/no-access"}
      refusal="permission-denied"
    />
  );
}
