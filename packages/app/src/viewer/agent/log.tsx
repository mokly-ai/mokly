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

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ErrorDetails } from "../../components/error-details";
import type {
  AgentFileDiff,
  AgentSessionEvent,
} from "../../data/agent-sessions";

import { SentChips } from "./attachments";
import type { AttachmentRead } from "./attachments";
import { agentCopy, agentName, sandboxLines, stopLines } from "./copy";
import { TurnFiles } from "./file-diff";
import type { DiffRead } from "./file-diff";
import { logEntries, turnTime, waitingSince } from "./log-model";
import type { LogEntry, TurnView } from "./log-model";
import type { SentMessage } from "./message-context";
import { replyBlocks } from "./reply-blocks";
import { offersRetry } from "./turn-retry";
import { TurnWork } from "./work";

/**
 * A session's log: the member's messages, the line of each end of the
 * sandbox, and each turn as its work, its reply and its end, whose chips
 * open each changed file's diff under the turn.
 */

/** The diff read of a changed file of the shown session, by turn and place. */
type TurnDiffRead = (turnId: string, index: number) => Promise<AgentFileDiff>;

/** Working, with the time since the member sent the message, counted each second. */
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
  return (
    <AgentFailure
      title={agentCopy.failed.title}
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

/** One turn: what Claude said first, its work, its reply and its end. */
function Turn({
  turn,
  onRetry,
  readDiff,
}: {
  turn: TurnView;
  onRetry: (() => void) | undefined;
  readDiff: TurnDiffRead | undefined;
}) {
  return (
    <>
      {turn.lead.map((text, index) => (
        <AgentReply key={index} who={agentName} blocks={replyBlocks(text)} />
      ))}
      {turn.steps.length > 0 && (
        <TurnWork steps={turn.steps} running={turn.end === undefined} />
      )}
      {turn.reply !== undefined && (
        <AgentReply who={agentName} blocks={replyBlocks(turn.reply)} />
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
  readAttachment,
}: {
  entry: LogEntry;
  onRetry: ((messages: readonly SentMessage[]) => void) | undefined;
  readDiff: TurnDiffRead | undefined;
  readAttachment: AttachmentRead | undefined;
}) {
  switch (entry.kind) {
    case "prompt":
      return (
        <>
          <AgentPrompt
            who={entry.who === "you" ? agentCopy.you : entry.who.name}
          >
            {entry.body}
          </AgentPrompt>
          <SentChips
            context={entry.context}
            attachments={entry.attachments}
            read={readAttachment}
          />
        </>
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
 * The log of one session. `onRetry` sends the messages that started a failed
 * turn again, oldest first, for the session's starter only. `readDiff` reads
 * the diff of a changed file of the session's turns, which every reader of
 * the log may read; without it, the chips open nothing. `readAttachment` reads
 * a picture of a message in the same way. While a message waits
 * for its turn, as while the sandbox starts, the log ends with Working, as a
 * running turn does.
 */
export function SessionLog({
  events,
  readerId,
  onRetry,
  readDiff,
  readAttachment,
  waits = false,
}: {
  events: readonly AgentSessionEvent[];
  readerId: string;
  onRetry: ((messages: readonly SentMessage[]) => void) | undefined;
  readDiff?: TurnDiffRead;
  readAttachment?: AttachmentRead;
  /** Whether the session's activity says that a message waits or a turn runs. */
  waits?: boolean;
}) {
  const since = waits ? waitingSince(events) : undefined;
  return (
    <AgentLog label={agentCopy.log}>
      {logEntries(events, readerId).map((entry) => (
        <Entry
          key={entry.key}
          entry={entry}
          onRetry={onRetry}
          readDiff={readDiff}
          readAttachment={readAttachment}
        />
      ))}
      {since !== undefined && <RunningTime since={since} />}
    </AgentLog>
  );
}
