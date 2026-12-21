import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { viewBranch, viewPullRequest } from "../../../fixtures/view-sandbox";

import { LiveTag } from "./agent-stage";
import { PullRequestPage } from "./pull-request-page";
import { StandalonePage } from "./standalone-page";
import {
  StageViewFailed,
  StageViewMinutes,
  StageViewRepository,
  StageViewStarting,
} from "./view-sandbox-stage";

/**
 * The view sandbox of a reference with no ready publication, as Cal, a
 * member, sees it: a new project's default branch and his pull request #2.
 * The stage starts the sandbox when he opens the reference, shows its setup
 * steps and then its live screens, with Live in the stage's tag row. The pill
 * names the reference and, once the sandbox checked out its head, the short
 * SHA, and no state. A refused or failed start shows its card. Each is one
 * screen component that renders in both viewports.
 */

/** The drawing of the branch's view sandbox and of each of its states. */
const branchPath = "product/viewer/standalone/live";

/** The drawing of the pull request's view sandbox and of its start. */
const pullRequestPath = "product/viewer/pull-request/live";

/** The setup step that runs in the drawings of a start: the install. */
const installing = 1;

/** The branch's page, with the pill's SHA once the sandbox checked out. */
function BranchPage({
  viewport,
  screen,
  checkedOut,
  stage,
  tag,
}: {
  viewport: Viewport;
  screen: string;
  checkedOut: boolean;
  stage?: ReactNode;
  tag?: ReactNode;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={screen}
      subject={viewBranch.name}
      publicationMeta={checkedOut ? { sha: viewBranch.sha } : {}}
      {...(stage === undefined ? {} : { stage })}
      {...(tag === undefined ? {} : { tag })}
    />
  );
}

/** The branch's live screens, with Live after the change status. */
export function ViewSandboxLiveScreen({ viewport }: { viewport: Viewport }) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath}
      checkedOut
      tag={<LiveTag />}
    />
  );
}

/** The sandbox installs the branch's dependencies after its clone. */
export function ViewSandboxStartingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath + "/starting"}
      checkedOut
      stage={<StageViewStarting running={installing} />}
    />
  );
}

/** The workspace's session minutes are spent, so the start was refused. */
export function ViewSandboxMinutesScreen({ viewport }: { viewport: Viewport }) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath + "/minutes"}
      checkedOut={false}
      stage={<StageViewMinutes />}
    />
  );
}

/** Mokly cannot reach the repository, so the start was refused. */
export function ViewSandboxRepositoryScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath + "/repository"}
      checkedOut={false}
      stage={<StageViewRepository />}
    />
  );
}

/** The sandbox ended before its live screens were ready. */
export function ViewSandboxFailedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath + "/failed"}
      checkedOut
      stage={<StageViewFailed />}
    />
  );
}

/** The pull request's live screens, on Changes, with Live. */
export function ViewSandboxPullRequestScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      state="default"
      screen={pullRequestPath}
      pull={viewPullRequest}
      current={{ sha: viewPullRequest.sha }}
      tag={<LiveTag />}
    />
  );
}

/** The pull request's sandbox installs its dependencies. */
export function ViewSandboxPullRequestStartingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PullRequestPage
      viewport={viewport}
      state="default"
      screen={pullRequestPath + "/starting"}
      pull={viewPullRequest}
      current={{ sha: viewPullRequest.sha }}
      stage={<StageViewStarting running={installing} />}
    />
  );
}
