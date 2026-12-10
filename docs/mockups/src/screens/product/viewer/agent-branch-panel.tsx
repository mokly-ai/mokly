import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import type { ChangedFile } from "../../../fixtures/agent-files";
import { alexDone, turn } from "../../../fixtures/agent-session";

import { AgentPanel, SessionLog } from "./agent-panel";
import { RefusedBranchLine } from "./agent-pull-request";
import type { PullRequestRefusal } from "./agent-pull-request";
import { BranchLine, SessionTabs } from "./agent-tabs";
import type { PullRequestOffer, SessionTab } from "./agent-tabs";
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

/** How the tab's head draws: its tabs, the shown one, and the branch line. */
export interface BranchHead {
  tabs: readonly SessionTab[];
  current: number;
  /** The drawing's own entry path, which the shown tab names. */
  screen: string;
  commits: number;
  pullRequest: PullRequestOffer;
  /**
   * The refusal of the last press on Open pull request, if one stands,
   * which the branch line draws around itself in place of `pullRequest`.
   */
  refusal?: PullRequestRefusal;
  /** Whether the reader can add a session, which draws the row's +. */
  newSession?: boolean;
  /** Whether the session history is open. */
  history?: boolean;
}

/**
 * The Agent tab of an agent branch: the tab row and the branch line, with
 * the refusal of Open pull request around it, then the body, and under it
 * what `under` holds: the reader's composer with its lines, or what takes
 * its place or stands around it.
 */
export function BranchPanel({
  viewport,
  head,
  children,
  under = composerAtRest,
  sheet,
}: {
  viewport: Viewport;
  head: BranchHead;
  children: ReactNode;
  under?: UnderLog;
  /** Whether a phone's sheet is open on the tab, as by default, or closed. */
  sheet?: "open" | "closed";
}) {
  return (
    <AgentPanel
      viewport={viewport}
      under={under}
      {...(sheet === undefined ? {} : { sheet })}
      head={
        <>
          <SessionTabs
            tabs={head.tabs}
            current={head.current}
            screen={head.screen}
            newSession={head.newSession ?? true}
            history={head.history ?? false}
          />
          {head.refusal === undefined ? (
            <BranchLine commits={head.commits} pullRequest={head.pullRequest} />
          ) : (
            <RefusedBranchLine refusal={head.refusal} commits={head.commits} />
          )}
        </>
      }
    >
      {children}
    </AgentPanel>
  );
}

/** The head of the branch after Cal's first turn: one commit, pushed. */
export function pushedHead(screen: string): BranchHead {
  return {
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
 * the reader. `openDiff` names the file whose diff shows under the turn,
 * `after` adds what followed the turn in the log, `pullRequest` what the
 * branch line offers, `refusal` the refusal of Open pull request around
 * the branch line, and `under` what stands under the log.
 */
export function FinishedPanel({
  viewport,
  screen,
  shown = "wider",
  pullRequest = "offered",
  refusal,
  openDiff,
  after,
  under,
  sheet,
}: {
  viewport: Viewport;
  screen: string;
  /** The session that the tab shows: Cal's first one, or Alex's. */
  shown?: "wider" | "dark";
  pullRequest?: PullRequestOffer;
  refusal?: PullRequestRefusal;
  openDiff?: ChangedFile["name"];
  after?: ReactNode;
  under?: UnderLog;
  sheet?: "open" | "closed";
}) {
  return (
    <BranchPanel
      viewport={viewport}
      head={{
        ...pushedHead(screen),
        current: shown === "dark" ? 1 : 0,
        pullRequest,
        ...(refusal === undefined ? {} : { refusal }),
      }}
      {...(under === undefined ? {} : { under })}
      {...(sheet === undefined ? {} : { sheet })}
    >
      <SessionLog>
        <FinishedTurn
          facts={shown === "dark" ? alexDone : turn}
          {...(openDiff === undefined ? {} : { openDiff })}
        />
        {after}
      </SessionLog>
    </BranchPanel>
  );
}

/** The head of the new branch before its first commit. */
export function newHead(screen: string, running: boolean): BranchHead {
  return {
    tabs: firstTab(running),
    current: 0,
    screen,
    commits: 0,
    pullRequest: "none",
  };
}
