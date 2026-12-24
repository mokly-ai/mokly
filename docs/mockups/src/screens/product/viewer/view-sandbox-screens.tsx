import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { referenceHistory } from "../../../fixtures/build-history";
import type { CloudState } from "../../../fixtures/cloud-machine";
import { members } from "../../../fixtures/product";
import { viewBranch, viewPullRequest } from "../../../fixtures/view-sandbox";

import { namedReader } from "./account-trigger";
import type { AccountLabel } from "./account-trigger";
import type { AgentAccess } from "./published-viewer-types";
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
 * steps and then its live screens. The pill
 * names the reference and, once the sandbox checked out its head, the short
 * SHA, and no state. The bar's cloud says that the sandbox starts or runs. A
 * refused or failed start shows its card. Each is one
 * screen component that renders in both viewports.
 */

/** The drawing of the branch's view sandbox and of each of its states. */
const branchPath = "app/viewer/branch/live";

/** The drawing of the pull request's view sandbox and of its start. */
const pullRequestPath = "app/viewer/pull-request/live";

/** The setup step that runs in the drawings of a start: the install. */
const installing = 1;

/** The branch's page, with the pill's SHA once the sandbox checked out. */
function BranchPage({
  viewport,
  screen,
  checkedOut,
  stage,
  sha = viewBranch.sha,
  account,
  access,
  cloud,
}: {
  viewport: Viewport;
  screen: string;
  checkedOut: boolean;
  stage?: ReactNode;
  /** The short SHA that the sandbox checked out. */
  sha?: string;
  account?: AccountLabel;
  access?: AgentAccess;
  /** What the view sandbox does, while it starts or runs. */
  cloud?: CloudState;
}) {
  return (
    <StandalonePage
      viewport={viewport}
      state="default"
      screen={screen}
      subject={viewBranch.name}
      publicationMeta={checkedOut ? { sha } : {}}
      {...(account === undefined ? {} : { account })}
      {...(access === undefined ? {} : { access })}
      {...(stage === undefined ? {} : { stage })}
      {...(cloud === undefined ? {} : { cloud })}
    />
  );
}

/** The branch's live screens. */
export function ViewSandboxLiveScreen({ viewport }: { viewport: Viewport }) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath}
      checkedOut
      cloud="running"
    />
  );
}

/**
 * Sam, a reviewer without member access, reads the same live screens: every
 * reader of the project gets them, and his bar offers no New branch.
 */
export function ViewSandboxReaderScreen({ viewport }: { viewport: Viewport }) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath + "/reader"}
      cloud="running"
      checkedOut
      account={namedReader(members[2])}
      access="none"
    />
  );
}

/** The commit of the failed publication that History lists. */
const failedCommit = referenceHistory.find(
  (entry) => entry.kind === "publication" && entry.state === "failed",
);

/**
 * The branch at one commit with no ready publication, as History's row of a
 * failed publication opens it: the view sandbox pins that commit, follows no
 * push, and the pill names its short SHA.
 */
export function ViewSandboxCommitScreen({ viewport }: { viewport: Viewport }) {
  return (
    <BranchPage
      viewport={viewport}
      screen={branchPath + "/commit"}
      cloud="running"
      checkedOut
      sha={failedCommit?.sha ?? viewBranch.sha}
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
      cloud="starting"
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

/** The pull request's live screens, on Changes. */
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
      cloud="running"
      pull={viewPullRequest}
      current={{ sha: viewPullRequest.sha }}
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
      cloud="starting"
    />
  );
}
