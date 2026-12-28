import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { LayerBeneath } from "../../../components/layer-beneath";
import { agentBranch } from "../../../fixtures/agent-session";
import type { CloudState } from "../../../fixtures/cloud-machine";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";

import type { AccountLabel } from "./account-trigger";
import { StartCover } from "./agent-stage";
import { ViewerChrome } from "./chrome";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess, AgentTab } from "./published-viewer-types";
import type { SampleSelection } from "./sample-screen";
import { ViewerScreen } from "./screen";

/**
 * A publication that the stage shows: its short SHA, and whether its screens
 * hold the session's edit, so a drawing can name no publication and show the
 * screens of another.
 */
export interface StagePublication {
  sha: string;
  edited: boolean;
}

/** A branch with the publication that the stage shows of it. */
export interface ShownBranch extends StagePublication {
  name: string;
}

/**
 * What the stage of an agent drawing shows. The pill names the branch, and
 * the short SHA of a publication that the stage shows:
 *
 * - `live`: the agent branch's live screens, as the session changed them or
 *   not, with the part of the first frame that the reader selected.
 * - `starting`: the start branch's screens, dimmed under their note, while
 *   the sandbox starts: Cal's agent branch by default, or `branch`, which
 *   started from `from`.
 * - `paused`: the publication that a paused or lost sandbox leaves on the
 *   stage, the branch's newest or, while it has none, its start branch's,
 *   with its short SHA in the pill. A sandbox that `ended` leaves no cloud
 *   machine, so the bar draws no cloud.
 * - `published`: a branch's publication, with its short SHA in the pill. This is a branch that Mokly did not make, or an agent branch
 *   while the Agent tab reads it. The pill and stage keep that publication
 *   until the read answers.
 */
export type AgentStage =
  | { kind: "live"; edited: boolean; selected?: SampleSelection }
  | { kind: "starting"; branch?: { name: string; from: string } }
  | { kind: "paused"; publication: StagePublication; ended?: true }
  | { kind: "published"; branch: ShownBranch };

/**
 * The stage of a paused sandbox on Cal's agent branch: the branch's
 * newest publication, which holds the session's pushed edit.
 */
export const pausedStage = {
  kind: "paused",
  publication: agentBranch.publication,
} as const satisfies AgentStage;

/** The branch that Cal reads, which Mokly did not make. */
export const readBranch: ShownBranch = {
  name: publication.branch,
  sha: publication.sha,
  edited: false,
};

/** The stage of the same branch once its sandbox is lost or removed. */
export const endedStage: AgentStage = { ...pausedStage, ended: true };

/** What the bar's cloud says of the branch's machine, where it has one. */
function stageCloud(stage: AgentStage): CloudState | undefined {
  switch (stage.kind) {
    case "live":
      return "running";
    case "starting":
      return "starting";
    case "paused":
      return stage.ended === true ? undefined : "paused";
    case "published":
      return undefined;
  }
}

/** What the bar says of the stage; `open` draws the cloud's status open. */
export function stageSubject(
  stage: AgentStage,
  open = false,
): PublishedSubject {
  if (stage.kind === "published")
    return {
      label: stage.branch.name,
      kind: "branch",
      meta: { sha: stage.branch.sha },
    };
  const state = stageCloud(stage);
  return {
    label:
      stage.kind === "starting" && stage.branch !== undefined
        ? stage.branch.name
        : agentBranch.name,
    kind: "branch",
    ...(state === undefined ? {} : { cloud: { state, open } }),
    meta: stage.kind === "paused" ? { sha: stage.publication.sha } : {},
  };
}

/** Whether the stage's screens hold the session's edit. */
function stageEdited(stage: AgentStage): boolean {
  switch (stage.kind) {
    case "live":
      return stage.edited;
    case "starting":
      return false;
    case "paused":
      return stage.publication.edited;
    case "published":
      return stage.branch.edited;
  }
}

/** The Agent tab of a drawing: its panel over the stage that `stage` names. */
export function agentTab(stage: AgentStage, panel: ReactNode): AgentTab {
  return {
    panel,
    edited: stageEdited(stage),
    ...(stage.kind === "live" && stage.selected !== undefined
      ? { selected: stage.selected }
      : {}),
    ...(stage.kind === "starting"
      ? { cover: <StartCover from={stage.branch?.from ?? agentBranch.from} /> }
      : {}),
  };
}

/**
 * One drawing of the agents panel: the ready viewer with its right panel on
 * the Agent tab, at the width that every tab shares, or the panel's sheet
 * on that tab on a phone, as `panel` draws it.
 * The canvas keeps its room, because the tab floats over its edge as
 * Inspect does. `stage` says what the stage shows and what the pill says of
 * it.
 */
// status: "ahead" (agent sessions, Claude)
export function AgentPage({
  viewport,
  screen,
  panel,
  stage,
  project = sample.project,
  account,
  access = "start",
}: {
  viewport: Viewport;
  /** The drawing's own entry path. */
  screen: string;
  panel: ReactNode;
  stage: AgentStage;
  /** The project in the bar, when it is not Mokly Cloud. */
  project?: string;
  /** Who the bar calls the reader, when it is not Cal. */
  account?: AccountLabel;
  access?: AgentAccess;
}) {
  const shown = stageSubject(stage);
  return (
    <ViewerScreen
      id="app/viewer/branch"
      state="default"
      screen={screen}
      viewport={viewport}
      project={project}
      {...(account === undefined ? {} : { account })}
      heading={project + " · " + shown.label}
      published
      publishedSubject={shown}
      access={access}
      agent={agentTab(stage, panel)}
    />
  );
}

/**
 * A drawing of the agents panel with a dialog open over it, such as the
 * larger view of a picture: the dialog takes the document's main landmark
 * and heading, and the viewer with its Agent tab stays beneath it, inert, as
 * `ViewerPanelScreen` hosts a panel. `dialog` is the registered panel frame
 * with its content.
 */
// status: "ahead" (agent sessions, Claude)
export function AgentLayerPage({
  viewport,
  screen,
  panel,
  stage,
  dialog,
}: {
  viewport: Viewport;
  /** The drawing's own entry path. */
  screen: string;
  /** The Agent tab beneath the dialog. */
  panel: ReactNode;
  stage: AgentStage;
  dialog: ReactNode;
}) {
  return (
    <div className="folio-root fo-viewer-screen" data-mkc-screen={screen}>
      <LayerBeneath className="fo-viewer-backdrop">
        <ViewerChrome
          viewport={viewport}
          published
          layered
          publishedSubject={stageSubject(stage)}
          agent={agentTab(stage, panel)}
        />
      </LayerBeneath>
      <div id="main" role="main" className="fo-viewer-surface fo-canvas-panel">
        {dialog}
      </div>
    </div>
  );
}
