import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import {
  AgentFailure,
  AgentLog,
  AgentNote,
  AgentPrompt,
  AgentReply,
  AgentWorking,
} from "@mokly/ui/agent-log";

import { agentLabels } from "../../api/labels";
import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ErrorDetails } from "../../components/error-details";
import type {
  AgentFileDiff,
  AgentSessionEvent,
  SessionAgent,
} from "../../data/agent-sessions";

import { agentCopy, sandboxLines, stopLines } from "./copy";
import { TurnFiles } from "./file-diff";
import type { DiffRead } from "./file-diff";
import { logEntries, turnTime } from "./log-model";
import type { LogEntry, TurnView } from "./log-model";
import { replyBlocks } from "./reply-blocks";
import { LogAgent, useLogAgent } from "./session-agent";
import { offersRetry } from "./turn-retry";
import { TurnWork } from "./work";

/**
 * A session's log: the member's messages, the line of each end of the
 * sandbox, and each turn as its work, its reply and its end, whose chips
 * open each changed file's diff under the turn.
 */

/** The diff read of a changed file of the shown session, by turn and place. */
type TurnDiffRead = (turnId: string, index: number) => Promise<AgentFileDiff>;

/** How long a running turn has run, counted each second. */
function RunningTime({ since }: { since: string | undefined }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1_000);
    return () => clearInterval(timer);
  }, []);
  const started = since === undefined ? Number.NaN : Date.parse(since);
  return (
    <AgentWorking
      glyph={<AgentIcon name="running" size={14} />}
      label={agentCopy.working}
      time={Number.isNaN(started) ? "" : turnTime(now - started)}
    />
  );
}

/**
 * The failure of a turn, with the error's message in a closed Details, and
 * Try again only where a new message can help.
 */
function TurnFailure({
  end,
  onRetry,
}: {
  end: NonNullable<TurnView["end"]>;
  onRetry: (() => void) | undefined;
}) {
  const agent = useLogAgent();
  return (
    <AgentFailure
      title={agentCopy.failed.title[agent]}
      action={
        onRetry &&
        offersRetry(end) && (
          <Action
            label={agentCopy.failed.action}
            icon="retry"
            tone="secondary"
            size="sm"
            onPress={onRetry}
          />
        )
      }
      details={<ErrorDetails details={end.error?.message} />}
    />
  );
}

/**
 * A turn's end: the running time, or its outcome and its files. A stopped
 * turn shows its stop line and a failed one its failure, and each then shows
 * the foot of its time and chips only when it changed files. A finished turn
 * always shows the foot.
 */
function TurnEnd({
  turn,
  onRetry,
  readDiff,
}: {
  turn: TurnView;
  onRetry: (() => void) | undefined;
  readDiff: DiffRead | undefined;
}): ReactNode {
  const end = turn.end;
  if (!end) return <RunningTime since={turn.startedAt} />;
  // The line of a sandbox's end follows in its own event.
  if (end.cause === "sandbox") return null;
  const outcome =
    end.cause !== null ? (
      <AgentNote>{stopLines[end.cause]}</AgentNote>
    ) : end.state === "failed" ? (
      <TurnFailure end={end} onRetry={onRetry} />
    ) : null;
  return (
    <>
      {outcome}
      {(outcome === null || end.files.length > 0) && (
        <TurnFiles
          time={turnTime(end.durationMs)}
          files={end.files}
          read={readDiff}
        />
      )}
    </>
  );
}

/** One turn: what the agent said first, its work, its reply and its end. */
function Turn({
  turn,
  onRetry,
  readDiff,
}: {
  turn: TurnView;
  onRetry: (() => void) | undefined;
  readDiff: TurnDiffRead | undefined;
}) {
  const who = agentLabels[useLogAgent()];
  return (
    <>
      {turn.lead.map((text, index) => (
        <AgentReply key={index} who={who} blocks={replyBlocks(text)} />
      ))}
      {turn.steps.length > 0 && (
        <TurnWork steps={turn.steps} running={turn.end === undefined} />
      )}
      {turn.reply !== undefined && (
        <AgentReply who={who} blocks={replyBlocks(turn.reply)} />
      )}
      <TurnEnd
        turn={turn}
        onRetry={onRetry}
        readDiff={readDiff && ((index) => readDiff(turn.turnId, index))}
      />
    </>
  );
}

function Entry({
  entry,
  onRetry,
  readDiff,
}: {
  entry: LogEntry;
  onRetry: ((messages: readonly string[]) => void) | undefined;
  readDiff: TurnDiffRead | undefined;
}) {
  switch (entry.kind) {
    case "prompt":
      return (
        <AgentPrompt who={entry.who === "you" ? agentCopy.you : entry.who.name}>
          {entry.body}
        </AgentPrompt>
      );
    case "sandbox":
      return <AgentNote>{sandboxLines[entry.event.cause]}</AgentNote>;
    case "turn": {
      // A turn whose messages are not all in the log offers no Try again.
      const messages = entry.turn.messages;
      return (
        <Turn
          turn={entry.turn}
          onRetry={
            onRetry && messages !== undefined
              ? () => onRetry(messages)
              : undefined
          }
          readDiff={readDiff}
        />
      );
    }
  }
}

/**
 * The log of one session, which names the session's agent. `onRetry` sends
 * the messages that started a failed turn again, oldest first, for the
 * session's starter only. `readDiff` reads the diff of a changed file of the
 * session's turns, which every reader of the log may read; without it, the
 * chips open nothing.
 */
export function SessionLog({
  agent,
  events,
  readerId,
  onRetry,
  readDiff,
  children,
}: {
  agent: SessionAgent;
  events: readonly AgentSessionEvent[];
  readerId: string;
  onRetry: ((messages: readonly string[]) => void) | undefined;
  readDiff?: TurnDiffRead;
  /** What follows the events, such as the start of the sandbox. */
  children?: ReactNode;
}) {
  return (
    <LogAgent agent={agent}>
      <AgentLog label={agentCopy.log}>
        {logEntries(events, readerId).map((entry) => (
          <Entry
            key={entry.key}
            entry={entry}
            onRetry={onRetry}
            readDiff={readDiff}
          />
        ))}
        {children}
      </AgentLog>
    </LogAgent>
  );
}
