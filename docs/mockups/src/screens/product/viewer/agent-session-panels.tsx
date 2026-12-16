import type { Viewport } from "@mokly/mokly";
import { AgentTabState } from "@mokly/ui/agent-tab";

import { agentCopy } from "../../../fixtures/agent-copy";
import type { LoginAgent } from "../../../fixtures/agent-logins";
import { agentBranch, sessions } from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { iconSize } from "../icons";

import {
  bothTabs,
  BranchPanel,
  newHead,
  pushedHead,
} from "./agent-branch-panel";
import { SessionLog } from "./agent-panel";
import { useSessionAgent } from "./agent-session-agent";
import type { ComposerState } from "./agent-session-composer";
import type { StopNotice } from "./agent-stop-notices";
import { readerTabs, reviewerReader, starterReader } from "./agent-tabs";
import type { PullRequestOffer, TabReader } from "./agent-tabs";
import {
  AlexTurn,
  FailedTurn,
  FinishedTurn,
  RunningTurn,
  StartingTurn,
  StoppedTurn,
} from "./agent-turns";
import type { TurnStop } from "./agent-turns";
import { blankComposerAtRest } from "./agent-under";
import type { UnderLog } from "./agent-under";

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
      under={{ kind: "composer", composer: { working: true } }}
    >
      <SessionLog>
        <RunningTurn />
      </SessionLog>
    </BranchPanel>
  );
}

/**
 * The first message of the new branch while its sandbox starts. The
 * composer is ready, with Send disabled while its field is blank, and a
 * message sent now joins the first turn.
 */
export function StartingPanel({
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
      under={blankComposerAtRest}
    >
      <SessionLog>
        <StartingTurn />
      </SessionLog>
    </BranchPanel>
  );
}

/**
 * The first turn failed after its reads, with Try again in the log, in a
 * session of `agent`, Claude unless the drawing names another.
 */
export function FailedPanel({
  viewport,
  screen,
  agent,
}: {
  viewport: Viewport;
  screen: string;
  agent?: LoginAgent;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={newHead(screen, false)}
      {...(agent === undefined ? {} : { agent })}
    >
      <SessionLog>
        <FailedTurn />
      </SessionLog>
    </BranchPanel>
  );
}

/**
 * The first turn stopped, by Cal, at the 2-hour limit, or when the
 * workspace's session minutes or its Mokly credits ran out, with the note
 * that says which. The composer is ready again, unless `under` puts the
 * notice that the next turn gets in its place, or a line over it.
 */
export function StoppedPanel({
  viewport,
  screen,
  by,
  under,
}: {
  viewport: Viewport;
  screen: string;
  by: TurnStop;
  under?: UnderLog;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={newHead(screen, false)}
      {...(under === undefined ? {} : { under })}
    >
      <SessionLog>
        <StoppedTurn by={by} />
      </SessionLog>
    </BranchPanel>
  );
}

/** What stands under a draft's empty session. */
function draftUnder(
  next: { composer: ComposerState } | { notice: StopNotice },
): UnderLog {
  return "composer" in next
    ? { kind: "composer", composer: next.composer }
    : { kind: "notice", notice: next.notice };
}

/**
 * A draft's empty session, with the line that says where the agent of its
 * model works.
 */
export function DraftState() {
  const agent = useSessionAgent();
  return (
    <AgentTabState
      glyph={<AgentGlyph name="agent" size={iconSize.state} />}
      title={agentCopy.draft.title}
      detail={agentCopy.draft.detail(agent, agentBranch.name)}
    />
  );
}

/**
 * A draft tab from the row's +: Untitled, shown after the branch's other
 * tabs, with its empty session and the composer, whose clip and model menu
 * lead to the drawings of their popovers, or show them. While the workspace
 * gets no new sandbox time, the spent notice takes the composer's place, and
 * while Mokly cannot use the reader's GitHub token, the sign-in notice does.
 * A draft takes the agent of its model, Claude unless `agent` says Codex.
 */
export function DraftTabPanel({
  viewport,
  screen,
  next,
  pullRequest = "offered",
  agent,
}: {
  viewport: Viewport;
  screen: string;
  /** The composer's clip and model menu, or the notice in its place. */
  next: { composer: ComposerState } | { notice: StopNotice };
  /** What the branch line offers of the pull request. */
  pullRequest?: PullRequestOffer;
  agent?: LoginAgent;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      {...(agent === undefined ? {} : { agent })}
      head={{
        ...pushedHead(screen),
        tabs: [...bothTabs, { session: "draft" }],
        current: 2,
        pullRequest,
      }}
      under={draftUnder(next)}
    >
      <DraftState />
    </BranchPanel>
  );
}

/** Cal after he hid Alex's tab, whose history this drawing opens. */
const hidAlex: TabReader = { ...starterReader, hidden: ["dark"] };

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
        reader: hidAlex,
        tabs: readerTabs(hidAlex),
        history: true,
      }}
    >
      <SessionLog>
        <FinishedTurn />
      </SessionLog>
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
      under={{ kind: "runs", starter: sessions.dark.starter }}
    >
      <SessionLog>
        <AlexTurn />
      </SessionLog>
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
      head={{
        ...pushedHead(screen),
        reader: reviewerReader,
        pullRequest: "none",
      }}
      under={{ kind: "runs", starter: sessions.wider.starter }}
    >
      <SessionLog>
        <FinishedTurn who={sessions.wider.starter} />
      </SessionLog>
    </BranchPanel>
  );
}
