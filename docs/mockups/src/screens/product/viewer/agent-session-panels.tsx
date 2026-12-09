import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { agentCopy } from "../../../fixtures/agent-copy";
import { agentBranch, sessions } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { iconSize } from "../icons";

import {
  bothTabs,
  BranchPanel,
  newHead,
  pushedHead,
} from "./agent-branch-panel";
import type { ClipState } from "./agent-composer";
import { RunsLine } from "./agent-notices";
import { AgentLog, PanelState } from "./agent-panel";
import type { PullRequestOffer } from "./agent-tabs";
import {
  AlexTurn,
  FailedTurn,
  FinishedTurn,
  RunningTurn,
  StartingTurn,
  StoppedTurn,
} from "./agent-turns";
import type { TurnStop } from "./agent-turns";

/**
 * The sessions of Cal's agent branch beside its finished turn: its first
 * turn while it starts, runs, fails or stops, a draft tab, the session
 * history, Alex's session that Cal follows, and a reviewer's tab.
 */

/** The first turn runs: its open group, Working, and Stop beside Send. */
export function WorkingPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={newHead(screen, true)}
      composer={{ working: true }}
    >
      <AgentLog>
        <RunningTurn />
      </AgentLog>
    </BranchPanel>
  );
}

/**
 * The first message of the new branch while its sandbox starts. The
 * composer is ready, and a message sent now joins the first turn.
 */
export function StartingPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <BranchPanel viewport={viewport} head={newHead(screen, true)}>
      <AgentLog>
        <StartingTurn />
      </AgentLog>
    </BranchPanel>
  );
}

/** The first turn failed after its reads, with Try again in the log. */
export function FailedPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <BranchPanel viewport={viewport} head={newHead(screen, false)}>
      <AgentLog>
        <FailedTurn />
      </AgentLog>
    </BranchPanel>
  );
}

/**
 * The first turn stopped, by Cal, at the 2-hour limit, or when the
 * workspace's session minutes or its Mokly credits ran out, with the note
 * that says which. The composer is ready again, unless `footer` holds the
 * notice that the next turn gets in its place.
 */
export function StoppedPanel({
  viewport,
  screen,
  by,
  footer,
}: {
  viewport: Viewport;
  screen: string;
  by: TurnStop;
  footer?: ReactNode;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={newHead(screen, false)}
      {...(footer === undefined ? {} : { footer })}
    >
      <AgentLog>
        <StoppedTurn by={by} />
      </AgentLog>
    </BranchPanel>
  );
}

/**
 * A draft tab from the row's +: Untitled, shown after the branch's other
 * tabs, with its empty session and the composer, whose clip leads to the
 * drawing of its popover, or shows the popover. While the workspace gets no
 * new sandbox time, the spent notice takes the composer's place, and while
 * Mokly cannot use the reader's GitHub token, the sign-in notice does.
 */
export function DraftTabPanel({
  viewport,
  screen,
  next,
  pullRequest = "offered",
}: {
  viewport: Viewport;
  screen: string;
  /** The composer's clip, or the notice in the composer's place. */
  next: { clip: ClipState } | { footer: ReactNode };
  /** What the branch line offers of the pull request. */
  pullRequest?: PullRequestOffer;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{
        ...pushedHead(screen),
        tabs: [...bothTabs, { session: "draft" }],
        current: 2,
        pullRequest,
      }}
      {...("clip" in next ? { composer: { clip: next.clip } } : next)}
    >
      <PanelState
        glyph={<AgentGlyph name="agent" size={iconSize.state} />}
        title={agentCopy.draft.title}
        detail={agentCopy.draft.detail(agentBranch.name)}
      />
    </BranchPanel>
  );
}

/**
 * The session history open at the row's end: Cal hid Alex's tab, and the
 * history lists both sessions, Alex's as hidden.
 */
export function HistoryPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{
        ...pushedHead(screen),
        tabs: [{ session: "wider" }],
        history: true,
      }}
    >
      <AgentLog>
        <FinishedTurn />
      </AgentLog>
    </BranchPanel>
  );
}

/**
 * Alex's session, which Cal follows while its turn runs: only its starter
 * sends its messages, so a line takes the composer's place.
 */
export function ReaderPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{
        ...pushedHead(screen),
        tabs: [{ session: "wider" }, { session: "dark", running: true }],
        current: 1,
      }}
      footer={<RunsLine starter={sessions.dark.starter} />}
    >
      <AgentLog>
        <AlexTurn />
      </AgentLog>
    </BranchPanel>
  );
}

/**
 * A reviewer reads the branch: no + in the row, nothing offered of the pull
 * request, and in the composer's place the line that names the starter.
 */
export function ReviewerPanel({
  viewport,
  screen,
}: {
  viewport: Viewport;
  screen: string;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{ ...pushedHead(screen), pullRequest: "none", newSession: false }}
      footer={<RunsLine starter={sessions.wider.starter} />}
    >
      <AgentLog>
        <FinishedTurn who={sessions.wider.starter} />
      </AgentLog>
    </BranchPanel>
  );
}
