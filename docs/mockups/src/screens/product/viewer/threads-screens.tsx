import type { Viewport } from "@mokly/mokly";

import { defaultBranch } from "../../../fixtures/agent-session";
import { members, sample } from "../../../fixtures/product";
import {
  bunThread,
  heroThread,
  manyThreads,
  pricingPrompt,
  pricingThread,
  threads,
  threadsPath,
  threadStartingPath,
} from "../../../fixtures/threads";

import { namedReader } from "./account-trigger";
import { ReviewerPanel, StartingPanel } from "./agent-session-panels";
import { BranchDraftPanel } from "./agent-start-panels";
import { slotBars } from "./published-bar";
import { ReferenceTrigger } from "./reference-trigger";
import { ViewerScreen } from "./screen";
import { ThreadsPage } from "./threads-page";
import { ThreadsPanel } from "./threads-panel";
import { StageViewStarting } from "./view-sandbox-stage";

/**
 * The drawings of the Threads panel: the project's threads over the
 * catalogue, a project with no thread, the read of the threads and its
 * failure, a long list, a reviewer's list, a thread that started without a
 * message, and a thread whose branch has nothing published. Each is one
 * screen component that renders in both viewports.
 */

/** The project's threads, with Cal's open. */
export function ThreadsScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={threadsPath}
      threads={<ThreadsPanel current={heroThread.id} />}
    />
  );
}

/** A project with no thread: the default branch alone, open. */
export function ThreadsEmptyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={threadsPath + "/empty"}
      threads={<ThreadsPanel rows={[]} current="main" />}
      onMain
    />
  );
}

/** The read of the threads, while the viewer beside it is ready. */
export function ThreadsLoadingScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={threadsPath + "/loading"}
      threads={<ThreadsPanel current="main" read="reading" />}
      onMain
    />
  );
}

/** The failed read of the threads, with its retry. */
export function ThreadsErrorScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={threadsPath + "/error"}
      threads={<ThreadsPanel current="main" read="failed" />}
      onMain
    />
  );
}

/** More threads than half of the panel holds: the list scrolls. */
export function ThreadsManyScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={threadsPath + "/many"}
      threads={<ThreadsPanel rows={manyThreads} current={heroThread.id} />}
    />
  );
}

/** Sam, a reviewer, reads every thread and changes none. */
export function ThreadsReaderScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={threadsPath + "/reader"}
      threads={<ThreadsPanel current={heroThread.id} write={false} />}
      account={namedReader(members[2])}
      access="read"
      panel={
        <ReviewerPanel
          viewport={viewport}
          screen={threadsPath + "/reader"}
          {...(viewport === "mobile" ? { sheet: "closed" as const } : {})}
        />
      }
    />
  );
}

/**
 * A new thread with no message: its branch starts at the default branch's
 * commit, so the stage shows that commit's screens, and the Agent tab is
 * ready for the first message.
 */
export function ThreadStartedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ThreadsPage
      viewport={viewport}
      phone="threads"
      screen={pricingThread.to}
      threads={
        <ThreadsPanel
          rows={[pricingThread, ...threads]}
          current={pricingThread.id}
        />
      }
      thread={pricingThread.title}
      stage={{
        kind: "published",
        branch: {
          name: pricingThread.branch,
          sha: defaultBranch.sha,
          edited: false,
        },
      }}
      panel={
        <BranchDraftPanel
          viewport={viewport}
          {...(viewport === "mobile" ? { sheet: "closed" as const } : {})}
        />
      }
    />
  );
}

/**
 * A new thread with a first message: its branch exists, its sandbox starts,
 * and the stage keeps the start branch's screens until the live screens. Its
 * row shows the time of the message until the first turn runs. A phone opens
 * the Agent tab's sheet on the message.
 */
export function ThreadStartingScreen({ viewport }: { viewport: Viewport }) {
  const branch = { name: pricingThread.branch, from: defaultBranch.name };
  const screen = threadStartingPath;
  return (
    <ThreadsPage
      viewport={viewport}
      phone="agent"
      screen={screen}
      threads={
        <ThreadsPanel
          rows={[pricingThread, ...threads]}
          current={pricingThread.id}
        />
      }
      thread={pricingThread.title}
      stage={{ kind: "starting", branch }}
      panel={
        <StartingPanel
          viewport={viewport}
          screen={screen}
          thread={{ from: branch.from, prompt: pricingPrompt }}
        />
      }
    />
  );
}

/**
 * Alex's thread, whose branch has nothing published: the cloud's own stage
 * holds no catalogue, so the Threads panel floats alone beside its card. A
 * phone has no left panel there, and its pill opens the threads.
 */
export function ThreadUnpublishedScreen({ viewport }: { viewport: Viewport }) {
  return (
    <ViewerScreen
      id="app/viewer/branch"
      state="default"
      screen={bunThread.to}
      viewport={viewport}
      heading={sample.project + " · " + bunThread.title}
      cloud="starting"
      publication={slotBars(viewport).map((bar) => (
        <ReferenceTrigger
          key={bar.part ?? "compact"}
          bar={bar}
          kind="branch"
          reference={bunThread.branch}
          thread={bunThread.title}
          meta={{}}
          to="app/viewer/menus/command-palette/threads"
        />
      ))}
      rail={<ThreadsPanel current={bunThread.id} split={false} />}
    >
      <StageViewStarting running={1} />
    </ViewerScreen>
  );
}
