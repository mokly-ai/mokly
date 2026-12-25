import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";
import { AgentTabState } from "@mokly/ui/agent-tab";

import { sample } from "../../../fixtures/product";
import {
  heroThread,
  mainBranchName,
  newThreadPath,
  threadCopy,
} from "../../../fixtures/threads";
import { AgentGlyph } from "../agent-icons";
import { iconSize } from "../icons";
import { Action } from "../page-parts";

import type { AccountLabel } from "./account-trigger";
import { FinishedPanel } from "./agent-branch-panel";
import { agentTab, stageSubject } from "./agent-page";
import type { AgentStage } from "./agent-page";
import { AgentPanel } from "./agent-panel";
import { mainBranch } from "./agent-screens";
import { agentPath } from "./agent-tabs";
import type { PublishedSubject } from "./published-slots";
import type { AgentAccess, ThreadsView } from "./published-viewer-types";
import { ViewerScreen } from "./screen";

/**
 * The ready viewer with the Threads panel over its catalogue. A desktop
 * shows both in the left panel, beside the open Agent tab. A phone holds
 * both in one sheet, which the dock's catalogue control opens, so the
 * drawings of the panel open that sheet there.
 */

/** Cal's thread on the stage, with its branch's live screens. */
export const heroStage: AgentStage = { kind: "live", edited: true };

/** The default branch on the stage, where no thread stands. */
export const mainStage: AgentStage = { kind: "published", branch: mainBranch };

/** What the bar says of a stage: the thread's title before its branch. */
export function threadSubject(
  stage: AgentStage,
  thread: string | undefined,
): PublishedSubject {
  return {
    ...stageSubject(stage),
    ...(thread === undefined ? {} : { thread }),
  };
}

/** The Agent tab of Cal's thread, whose sheet a phone keeps closed. */
export function HeroPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <FinishedPanel
      viewport={viewport}
      screen={screen}
      {...(viewport === "mobile" ? { sheet: "closed" as const } : {})}
    />
  );
}

/**
 * The Agent tab on the default branch, which holds no session: New thread is
 * its one way on, for a reader who can add one.
 */
export function MainPanel({
  viewport,
  write = true,
}: {
  viewport: Viewport;
  write?: boolean;
}) {
  return (
    <AgentPanel
      viewport={viewport}
      under={{ kind: "none" }}
      {...(viewport === "mobile" ? { sheet: "closed" as const } : {})}
    >
      <AgentTabState
        glyph={<AgentGlyph name="agent" size={iconSize.state} />}
        title={threadCopy.onMain}
        {...(write
          ? {
              action: (
                <Action
                  instance="agent-new-thread"
                  label={threadCopy.add}
                  tone="primary"
                  size="md"
                  to={newThreadPath}
                />
              ),
            }
          : {})}
      />
    </AgentPanel>
  );
}

/** One drawing of the Threads panel. */
// status: "ahead" (threads)
export function ThreadsPage({
  viewport,
  screen,
  threads,
  stage = heroStage,
  thread = heroThread.title,
  onMain = false,
  panel,
  account,
  access = "start",
  layer,
}: {
  viewport: Viewport;
  screen: string;
  threads: ReactNode;
  stage?: AgentStage;
  /** The open thread's title. */
  thread?: string;
  /** Whether the default branch is open, which is no thread. */
  onMain?: boolean;
  /** The Agent tab, which is Cal's finished turn by default. */
  panel?: ReactNode;
  account?: AccountLabel;
  access?: AgentAccess;
  /** A layer over the viewer, such as a row's menu. */
  layer?: ReactNode;
}) {
  const shown = onMain ? mainStage : stage;
  const view: ThreadsView = { panel: threads, sheet: viewport === "mobile" };
  const tab =
    panel ??
    (onMain ? (
      <MainPanel viewport={viewport} />
    ) : (
      <HeroPanel viewport={viewport} screen={agentPath} />
    ));
  return (
    <>
      <ViewerScreen
        id="app/viewer/branch"
        state="default"
        screen={screen}
        viewport={viewport}
        {...(account === undefined ? {} : { account })}
        heading={sample.project + " · " + (onMain ? mainBranchName : thread)}
        published
        publishedSubject={threadSubject(shown, onMain ? undefined : thread)}
        access={access}
        agent={agentTab(shown, tab)}
        threads={view}
      />
      {layer}
    </>
  );
}
