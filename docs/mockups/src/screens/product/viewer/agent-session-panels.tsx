import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import {
  agentCopy,
  otherSession,
  session,
} from "../../../fixtures/agent-session";

import { AgentComposer } from "./agent-composer";
import type { ComposerState } from "./agent-composer";
import type { CreditLine } from "./agent-notices";
import { CreditNotice } from "./agent-notices";
import { AgentLog, AgentPanel } from "./agent-panel";
import type { AgentStatus } from "./agent-panel";
import { AgentPublish } from "./agent-publish";
import type { PublishState } from "./agent-publish";
import {
  FailedTurn,
  FinishedTurn,
  RunningTurn,
  StartedNote,
} from "./agent-turns";
import type { TurnStop } from "./agent-turns";

/** The session's states, as the head names them beside the agent. */
export const statuses = {
  ready: { label: agentCopy.states.ready, tone: "success" },
  working: { label: agentCopy.states.working, tone: "warning" },
  starting: { label: agentCopy.states.starting, tone: "neutral" },
  stopped: { label: agentCopy.states.stopped, tone: "neutral" },
  ended: { label: agentCopy.states.ended, tone: "neutral" },
} as const satisfies Record<string, AgentStatus>;

/**
 * A session's panel: its log, then what stays under it: a credit line, the
 * composer, and Publish while the session holds unpublished changes. Its
 * head offers End session, because every reader of a drawn session is its
 * starter or an owner, until `end` says that the session cannot end.
 */
export function SessionPanel({
  viewport,
  status = statuses.ready,
  log,
  credits,
  composer = {},
  publish,
  footer,
  sheet,
  end = true,
}: {
  viewport: Viewport;
  status?: AgentStatus;
  log: ReactNode;
  credits?: CreditLine;
  composer?: ComposerState;
  publish?: PublishState;
  /** What takes the composer's place, such as a notice. */
  footer?: ReactNode;
  /** Whether a phone's sheet is open on the tab, as by default, or closed. */
  sheet?: "open" | "closed";
  /** Whether the session can end, which draws End session in the head. */
  end?: boolean;
}) {
  // A notice or a refusal under the log needs the expanded sheet's room.
  const tall =
    footer !== undefined ||
    (publish !== undefined &&
      publish.kind !== "ready" &&
      publish.kind !== "busy");
  return (
    <AgentPanel
      viewport={viewport}
      title={session.agent}
      status={status}
      expanded={tall}
      end={end}
      {...(sheet === undefined ? {} : { sheet })}
      footer={
        <>
          {credits && <CreditNotice line={credits} />}
          {footer ?? <AgentComposer {...composer} />}
          {publish && <AgentPublish state={publish} />}
        </>
      }
    >
      <AgentLog>{log}</AgentLog>
    </AgentPanel>
  );
}

/** Publish to the session's branch, which a finished turn offers. */
export const publishReady: PublishState = {
  kind: "ready",
  branch: session.branch,
};

/**
 * The session after a turn that changed two files: the message, the steps,
 * a diff for each file and the reply, with Publish ready. `after` adds what
 * followed the turn, such as a result of Publish.
 */
export function FinishedPanel({
  viewport,
  publish = publishReady,
  credits,
  after,
  footer,
}: {
  viewport: Viewport;
  /** Publish, or nothing once the change is published. */
  publish?: PublishState | null;
  credits?: CreditLine;
  after?: ReactNode;
  /** What takes the composer's place, such as a notice. */
  footer?: ReactNode;
}) {
  return (
    <SessionPanel
      viewport={viewport}
      log={
        <>
          <StartedNote />
          <FinishedTurn />
          {after}
        </>
      }
      {...(credits === undefined ? {} : { credits })}
      {...(publish === null ? {} : { publish })}
      {...(footer === undefined ? {} : { footer })}
    />
  );
}

/** A turn that runs: the steps, the streamed reply, and Stop in Send's place. */
export function WorkingPanel({ viewport }: { viewport: Viewport }) {
  return (
    <SessionPanel
      viewport={viewport}
      status={statuses.working}
      log={
        <>
          <StartedNote />
          <RunningTurn />
        </>
      }
      composer={{ working: true }}
    />
  );
}

/** A turn that failed, with Try again in the log. */
export function FailedPanel({ viewport }: { viewport: Viewport }) {
  return (
    <SessionPanel
      viewport={viewport}
      log={
        <>
          <StartedNote />
          <FailedTurn />
        </>
      }
    />
  );
}

/**
 * A turn that stopped, with the reply as far as it went: its member stopped
 * it, or Mokly did at the 2-hour limit of a turn.
 */
export function StoppedPanel({
  viewport,
  by = "member",
}: {
  viewport: Viewport;
  by?: TurnStop;
}) {
  return (
    <SessionPanel
      viewport={viewport}
      log={
        <>
          <StartedNote />
          <RunningTurn stopped={by} />
        </>
      }
    />
  );
}

/**
 * A session that is ready for its first message, or the same session with a
 * phone's sheet closed.
 */
export function ReadyPanel({
  viewport,
  sheet,
}: {
  viewport: Viewport;
  sheet?: "open" | "closed";
}) {
  return (
    <SessionPanel
      viewport={viewport}
      log={<StartedNote />}
      {...(sheet === undefined ? {} : { sheet })}
    />
  );
}

/**
 * Another member's session, which the reader follows: the same log, and in
 * the composer's place the line that says whose session it is.
 */
export function ReaderPanel({ viewport }: { viewport: Viewport }) {
  return (
    <SessionPanel
      viewport={viewport}
      status={statuses.working}
      log={
        <>
          <StartedNote />
          <RunningTurn who={otherSession.starter} />
        </>
      }
      footer={<p className="fo-agent-aside">{agentCopy.reader}</p>}
    />
  );
}
