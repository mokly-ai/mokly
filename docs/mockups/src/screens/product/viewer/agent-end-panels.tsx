import type { Viewport } from "@mokly/mokly";

import { agentCopy } from "../../../fixtures/agent-session";
import { Action } from "../page-parts";

import { AgentBlock } from "./agent-notices";
import { publishReady, SessionPanel, statuses } from "./agent-session-panels";
import { FinishedTurn, StartedNote, UpdateTurn } from "./agent-turns";

/**
 * The panels of a session's end and of its update onto a moved branch, both
 * after the turn that changed two files.
 */

/** Who ended a session: its starter, an owner, or no one, after it went unused. */
export type SessionEnd = "you" | "owner" | "idle";

/** The notice of each end, which says who ended the session. */
const endTitles = {
  you: agentCopy.end.byYou,
  owner: agentCopy.end.byOwner,
  idle: agentCopy.end.idle,
} as const satisfies Record<SessionEnd, string>;

/**
 * A session that ended: its log stays, and the notice in the composer's
 * place says who ended it, or that it ended unused, with the way to start a
 * new session. The session keeps its change, so Publish stays.
 */
export function EndedPanel({
  viewport,
  by = "you",
}: {
  viewport: Viewport;
  by?: SessionEnd;
}) {
  return (
    <SessionPanel
      viewport={viewport}
      status={statuses.ended}
      end={false}
      log={
        <>
          <StartedNote />
          <FinishedTurn />
        </>
      }
      footer={
        <AgentBlock
          title={endTitles[by]}
          action={
            <Action
              instance="agent-start-again"
              label={agentCopy.lost.action}
              tone="secondary"
              size="sm"
            />
          }
        />
      }
      publish={publishReady}
    />
  );
}

/**
 * Update session as a turn: the log adds the update's turn after the first
 * one. While it runs, Stop takes Send's place and Publish waits for it. Once
 * the agent resolved the overlap, Publish is ready again.
 */
export function UpdatePanel({
  viewport,
  running = false,
}: {
  viewport: Viewport;
  running?: boolean;
}) {
  return (
    <SessionPanel
      viewport={viewport}
      status={running ? statuses.working : statuses.ready}
      log={
        <>
          <StartedNote />
          <FinishedTurn />
          <UpdateTurn running={running} />
        </>
      }
      composer={running ? { working: true } : {}}
      {...(running ? {} : { publish: publishReady })}
    />
  );
}
