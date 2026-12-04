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
import { AgentLog, PanelState } from "./agent-panel";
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
 * The first turn stopped, by Cal or at the 2-hour limit, with the note that
 * says which, and the composer ready again.
 */
export function StoppedPanel({
  viewport,
  screen,
  by,
}: {
  viewport: Viewport;
  screen: string;
  by: TurnStop;
}) {
  return (
    <BranchPanel viewport={viewport} head={newHead(screen, false)}>
      <AgentLog>
        <StoppedTurn by={by} />
      </AgentLog>
    </BranchPanel>
  );
}

/**
 * A draft tab from the row's +: Untitled, shown after the branch's other
 * tabs, with its empty session and the composer, whose clip leads to the
 * drawing of its popover, or shows the popover.
 */
export function DraftTabPanel({
  viewport,
  screen,
  clip,
}: {
  viewport: Viewport;
  screen: string;
  clip: ClipState;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{
        ...pushedHead(screen),
        tabs: [...bothTabs, { session: "draft" }],
        current: 2,
      }}
      composer={{ clip }}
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
      footer={
        <p className="fo-agent-aside">
          {agentCopy.runs(sessions.dark.starter)}
        </p>
      }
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
      footer={
        <p className="fo-agent-aside">
          {agentCopy.runs(sessions.wider.starter)}
        </p>
      }
    >
      <AgentLog>
        <FinishedTurn who={sessions.wider.starter} />
      </AgentLog>
    </BranchPanel>
  );
}
