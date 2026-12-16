import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { LayerBeneath } from "../../../components/layer-beneath";
import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch } from "../../../fixtures/agent-session";
import { sample } from "../../../fixtures/product";
import { publication } from "../../../fixtures/publications";

import type { AccountLabel } from "./account-trigger";
import { BuildFailedTag, LiveTag, StartCover } from "./agent-stage";
import { ViewerChrome } from "./chrome";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess, AgentTab } from "./published-viewer";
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
 * What the stage of an agent drawing shows, and what the pill says of it:
 *
 * - `live`: the agent branch's live screens, as the session changed them or
 *   not, with Live in the pill and in the stage's tag row, or, while serve's
 *   newest rebuild `failed`, Build failed in the tag row in place of Live.
 * - `starting`: the start branch's screens, dimmed under their note, while
 *   the sandbox starts, and Starting in the pill.
 * - `paused`: the publication that a paused or lost sandbox leaves on the
 *   stage, the branch's newest or, while it has none, its start branch's,
 *   and Paused with its short SHA in the pill.
 * - `published`: a branch's publication, with the Ready check and short SHA
 *   in the pill. This is a branch that Mokly did not make, or an agent branch
 *   while the Agent tab reads it. The pill and stage keep that publication
 *   until the read answers.
 */
export type AgentStage =
  | { kind: "live"; edited: boolean; build?: "failed" }
  | { kind: "starting" }
  | { kind: "paused"; publication: StagePublication }
  | { kind: "published"; branch: ShownBranch };

/**
 * The stage of a paused or lost sandbox on Cal's agent branch: the branch's
 * newest publication, which holds the session's pushed edit.
 */
export const pausedStage: AgentStage = {
  kind: "paused",
  publication: agentBranch.publication,
};

/** The branch that Cal reads, which Mokly did not make. */
export const readBranch: ShownBranch = {
  name: publication.branch,
  sha: publication.sha,
  edited: false,
};

/** What the pill says of the stage. */
function stageSubject(stage: AgentStage): PublishedSubject {
  if (stage.kind === "published")
    return {
      label: stage.branch.name,
      kind: "branch",
      meta: { state: "ready", detail: "Ready", sha: stage.branch.sha },
    };
  const state = stage.kind;
  const meta = { state, detail: agentCopy.states[state] } as const;
  return {
    label: agentBranch.name,
    kind: "branch",
    meta:
      stage.kind === "paused" ? { ...meta, sha: stage.publication.sha } : meta,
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
function agentTab(stage: AgentStage, panel: ReactNode): AgentTab {
  return {
    panel,
    edited: stageEdited(stage),
    ...(stage.kind === "live"
      ? { tag: stage.build === "failed" ? <BuildFailedTag /> : <LiveTag /> }
      : {}),
    ...(stage.kind === "starting"
      ? { cover: <StartCover from={agentBranch.from} /> }
      : {}),
  };
}

/**
 * One drawing of the agents panel: the ready viewer with its right panel on
 * the Agent tab, 440px wide, or 412px below the package's 73.75rem panel
 * step, or the panel's sheet on that tab on a phone, as `panel` draws it.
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
