import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { WriteFailure } from "../../../entries/design/write-failure.mockup";
import type { LoginAgent } from "../../../fixtures/agent-logins";
import { agentName, alexDone, turn } from "../../../fixtures/agent-session";
import { causes, failureReference } from "../../../fixtures/product-states";

import type { OpenDiff } from "./agent-files";
import { AgentPanel, SessionLog } from "./agent-panel";
import { RefusedBranchLine } from "./agent-pull-request";
import type { PullRequestRefusal } from "./agent-pull-request";
import { SessionAgent } from "./agent-session-agent";
import { BranchLine, SessionTabs, starterReader } from "./agent-tabs";
import type { PullRequestOffer, SessionTab, TabReader } from "./agent-tabs";
import { FinishedTurn } from "./agent-turns";
import { composerAtRest } from "./agent-under";
import type { UnderLog } from "./agent-under";

/**
 * The Agent tab on Cal's agent branch, `calummoore/lisbon-7k2q`: its tab
 * row, its branch line, a session's log and what stays under it.
 */

/** The branch's two sessions, Cal's shown first, with Alex's beside it. */
export const bothTabs: readonly SessionTab[] = [
  { session: "wider" },
  { session: "dark" },
];

/** The branch's first session alone, while its first turn starts or runs. */
const firstTab = (running: boolean): readonly SessionTab[] => [
  { session: "wider", running },
];

/**
 * How the tab's head draws: its reader, its tabs, the shown one, and the
 * branch line.
 */
export interface BranchHead {
  /** The reader whose row and session history the head draws. */
  reader: TabReader;
  /** The reader's tabs, as `readerTabs` gives them, with a draft or a turn. */
  tabs: readonly SessionTab[];
  current: number;
  /** The drawing's own entry path, which the shown tab names. */
  screen: string;
  commits: number;
  pullRequest: PullRequestOffer;
  /** The start branch, when it is not Cal's `calummoore/sydney-v1`. */
  from?: string;
  /**
   * The refusal of the last press on Open pull request, if one stands,
   * which the branch line draws around itself in place of `pullRequest`.
   */
  refusal?: PullRequestRefusal;
  /** Whether the session history is open. */
  history?: boolean;
  /**
   * Whether Mokly refused the last write of the tab row, a hide through the
   * shown tab's ×, which the row draws around itself.
   */
  rowRefused?: boolean;
}

/**
 * The tab row after Mokly refused a hide of its shown tab while it was busy,
 * by the Write failure rule: the row made the write, so the refusal stands
 * around it, in the cloud's class of a refusal in the tab's head, through
 * the registered write-failure fragment. The shared busy cause stands
 * directly above the row, announced as an alert, and Details with the
 * request reference directly beneath it, above the branch line. The row
 * keeps its tabs, and the × keeps its glyph and its name, because the row
 * has no label that could read Try again.
 */
function RefusedRow({ children }: { children: ReactNode }) {
  return (
    <div className="fo-agent-head-failure">
      <WriteFailure
        moklyInstance="agent-row-failure"
        cause={causes.busy}
        reference={failureReference}
        control={children}
      />
    </div>
  );
}

/**
 * The Agent tab of an agent branch: the tab row and the branch line, with
 * the refusal of Open pull request around it, then the body, and under it
 * what `under` holds: the reader's composer with its lines, or what takes
 * its place or stands around it. `agent` is the agent of the shown session,
 * whose name the log, the composer and the notices say.
 */
export function BranchPanel({
  viewport,
  head,
  children,
  under = composerAtRest,
  sheet,
  agent = agentName,
}: {
  viewport: Viewport;
  head: BranchHead;
  children: ReactNode;
  under?: UnderLog;
  /** Whether a phone's sheet is open on the tab, as by default, or closed. */
  sheet?: "open" | "closed";
  agent?: LoginAgent;
}) {
  const row = (
    <SessionTabs
      tabs={head.tabs}
      current={head.current}
      screen={head.screen}
      reader={head.reader}
      history={head.history ?? false}
    />
  );
  return (
    <SessionAgent agent={agent}>
      <AgentPanel
        viewport={viewport}
        under={under}
        {...(sheet === undefined ? {} : { sheet })}
        head={
          <>
            {head.rowRefused === true ? <RefusedRow>{row}</RefusedRow> : row}
            {head.refusal === undefined ? (
              <BranchLine
                commits={head.commits}
                pullRequest={head.pullRequest}
                {...(head.from === undefined ? {} : { from: head.from })}
              />
            ) : (
              <RefusedBranchLine
                refusal={head.refusal}
                commits={head.commits}
                {...(head.from === undefined ? {} : { from: head.from })}
              />
            )}
          </>
        }
      >
        {children}
      </AgentPanel>
    </SessionAgent>
  );
}

/** The head of the branch after Cal's first turn: one commit, pushed. */
export function pushedHead(screen: string): BranchHead {
  return {
    reader: starterReader,
    tabs: bothTabs,
    current: 0,
    screen,
    commits: 1,
    pullRequest: "offered",
  };
}

/**
 * The branch after Cal's first turn, which changed two files and pushed one
 * commit: the message, the folded work, the reply, the turn's time and its
 * files. `shown` shows Alex's own session after his turn instead, for Alex as
 * the reader. `open` names the file whose diff shows under the turn, with
 * what it shows, `after` adds what followed the turn in the log,
 * `pullRequest` what the branch line offers, `from` the start branch that
 * it names, `refusal` the refusal of Open pull request around the branch
 * line, `rowRefused` the refusal of a hide around the tab row, `under` what
 * stands under the log, and `agent` the agent of the shown session.
 */
export function FinishedPanel({
  viewport,
  screen,
  shown = "wider",
  pullRequest = "offered",
  from,
  refusal,
  rowRefused = false,
  open,
  after,
  under,
  sheet,
  agent,
}: {
  viewport: Viewport;
  screen: string;
  /** The session that the tab shows: Cal's first one, or Alex's. */
  shown?: "wider" | "dark";
  pullRequest?: PullRequestOffer;
  from?: string;
  refusal?: PullRequestRefusal;
  rowRefused?: boolean;
  open?: OpenDiff;
  after?: ReactNode;
  under?: UnderLog;
  sheet?: "open" | "closed";
  agent?: LoginAgent;
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{
        ...pushedHead(screen),
        current: shown === "dark" ? 1 : 0,
        pullRequest,
        rowRefused,
        ...(from === undefined ? {} : { from }),
        ...(refusal === undefined ? {} : { refusal }),
      }}
      {...(under === undefined ? {} : { under })}
      {...(sheet === undefined ? {} : { sheet })}
      {...(agent === undefined ? {} : { agent })}
    >
      <SessionLog>
        <FinishedTurn
          facts={shown === "dark" ? alexDone : turn}
          {...(open === undefined ? {} : { open })}
        />
        {after}
      </SessionLog>
    </BranchPanel>
  );
}

/** The head of the new branch before its first commit. */
export function newHead(screen: string, running: boolean): BranchHead {
  return {
    reader: starterReader,
    tabs: firstTab(running),
    current: 0,
    screen,
    commits: 0,
    pullRequest: "none",
  };
}
