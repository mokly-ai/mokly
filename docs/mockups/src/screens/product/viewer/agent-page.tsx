import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import "../../../../styles/product/agents.css";
import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch } from "../../../fixtures/agent-session";
import type { SandboxState } from "../../../fixtures/agent-session";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";

import type { AccountLabel } from "./account-trigger";
import { LiveTag, StartCover } from "./agent-stage";
import { readyDetail } from "./pill";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess } from "./published-viewer";
import { ViewerScreen } from "./screen";

/**
 * What the stage shows under the Agent tab of an agent branch, as its
 * sandbox decides: its live screens, the start branch's screens while its
 * sandbox starts, or its newest publication while its sandbox is paused or
 * lost.
 */
export type AgentStage = SandboxState;

/**
 * A branch with the publication that it shows: one that Mokly did not make,
 * or an agent branch before the tab's read answers.
 */
export interface ShownBranch {
  name: string;
  published: string;
  sha: string;
}

/** The branch that Cal reads, which Mokly did not make. */
export const readBranch: ShownBranch = {
  name: publication.branch,
  published: publication.published,
  sha: publication.sha,
};

/**
 * What the pill says of the agent branch on each stage. A paused stage
 * names the short SHA of the publication that it shows.
 */
function agentSubject(stage: AgentStage, pausedSha: string): PublishedSubject {
  const subject = {
    label: agentBranch.name,
    kind: "branch",
    state: stage,
    detail: agentCopy.states[stage],
  } as const;
  return stage === "paused" ? { ...subject, sha: pausedSha } : subject;
}

/** What the pill says of a branch that Mokly did not make. */
function branchSubject(branch: ShownBranch): PublishedSubject {
  return {
    label: branch.name,
    detail: readyDetail(branch.published),
    sha: branch.sha,
    kind: "branch",
  };
}

/**
 * One drawing of the agents panel: the ready viewer with its right panel on
 * the Agent tab, 440px wide, or 412px below the package's 73.75rem panel
 * step, or the panel's sheet on that tab on a phone.
 * The canvas keeps its room, because the tab floats over its edge as
 * Inspect does. On an agent branch, `stage` says what the stage shows and
 * the pill says Live, Starting or Paused: the live screens with Live in the
 * stage's tag row, the start branch's screens dimmed under their note, or
 * the branch's newest publication, or its start branch's, as `pausedSha`
 * names it, while the branch has none. `edited` draws the screens as the
 * session changed them. On a branch that Mokly did not make, `branch` names
 * it, and the stage shows its publication; so it does on an agent branch
 * while the Agent tab reads the branch, because the pill and the stage keep
 * the branch's publication until the read answers. `sheet` says that a
 * phone's sheet is closed, as `panel` draws it.
 */
// status: "ahead" (agent sessions, Claude)
export function AgentPage({
  viewport,
  screen,
  panel,
  stage,
  pausedSha = agentBranch.publication.sha,
  branch,
  edited = false,
  project = sample.project,
  account,
  access = "start",
}: {
  viewport: Viewport;
  /** The drawing's own entry path. */
  screen: string;
  panel: ReactNode;
  stage?: AgentStage;
  /** The short SHA of the publication that a paused stage shows. */
  pausedSha?: string;
  branch?: ShownBranch;
  edited?: boolean;
  /** The project in the bar, when it is not Mokly Cloud. */
  project?: string;
  /** Who the bar calls the reader, when it is not Cal. */
  account?: AccountLabel;
  access?: AgentAccess;
}) {
  const shown =
    branch !== undefined
      ? branchSubject(branch)
      : agentSubject(stage ?? "live", pausedSha);
  return (
    <ViewerScreen
      id="product/viewer/standalone"
      state="default"
      screen={screen}
      viewport={viewport}
      project={project}
      {...(account === undefined ? {} : { account })}
      heading={project + " · " + shown.label}
      published
      publishedSubject={shown}
      access={access}
      agent={{
        panel,
        edited: branch === undefined && stage !== "starting" && edited,
        ...(branch === undefined && (stage ?? "live") === "live"
          ? { tag: <LiveTag /> }
          : {}),
        ...(branch === undefined && stage === "starting"
          ? { cover: <StartCover from={agentBranch.from} /> }
          : {}),
      }}
    />
  );
}
