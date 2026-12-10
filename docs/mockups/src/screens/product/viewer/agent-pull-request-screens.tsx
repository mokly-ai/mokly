import type { Viewport } from "@mokly/mokly";

import { FinishedPanel } from "./agent-branch-panel";
import { AgentPage } from "./agent-page";
import type { PullRequestRefusal } from "./agent-pull-request";
import { agentPath } from "./agent-tabs";

/**
 * The drawings of Open pull request on Cal's agent branch while its request
 * runs and after the route answers: the link to the pull request that the
 * press opened or found, and each refusal around the branch line. Each is
 * one screen component that renders in both viewports.
 */

/**
 * The drawing of the pull request's link, whose variants draw the refusals
 * that keep the label of Open pull request, and whose folder holds the
 * press while its request runs and the refusal after which it reads Try
 * again.
 */
const pullRequestPath = agentPath + "/pull-request";

/**
 * The canonical finished branch with the head of the press: Open pull
 * request busy while its request runs, or what the route's answer left, the
 * link in place of Open pull request or the branch line with the refusal
 * around it.
 */
function PullRequestPage({
  viewport,
  screen,
  refusal,
  opening = false,
}: {
  viewport: Viewport;
  screen: string;
  refusal?: PullRequestRefusal;
  /** Whether the request of the press still runs. */
  opening?: boolean;
}) {
  return (
    <AgentPage
      viewport={viewport}
      screen={screen}
      stage={{ kind: "live", edited: true }}
      panel={
        refusal === undefined ? (
          <FinishedPanel
            viewport={viewport}
            screen={screen}
            pullRequest={opening ? "opening" : "opened"}
          />
        ) : (
          <FinishedPanel
            viewport={viewport}
            screen={screen}
            refusal={refusal}
          />
        )
      }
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

/**
 * Cal pressed Open pull request, and its request runs: the button keeps its
 * place with its working word and the busy spinner, and the rest of the tab
 * stays as it was.
 */
export function AgentPullRequestOpeningScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      screen={pullRequestPath + "/opening"}
      opening
    />
  );
}

/** GitHub refused Cal's GitHub token, so the cause asks for a new sign-in. */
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

/**
 * GitHub was unavailable at the press, which the same press can pass, so
 * Open pull request reads Try again under the shared cause.
 */
export function AgentPullRequestFailedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      screen={pullRequestPath + "/failed"}
      refusal="unavailable"
    />
  );
}
