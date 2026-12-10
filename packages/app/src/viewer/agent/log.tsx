import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import { AgentTurnFoot } from "@mokly/ui/agent-files";
import {
  AgentFailure,
  AgentLog,
  AgentNote,
  AgentPrompt,
  AgentReply,
  AgentWorking,
} from "@mokly/ui/agent-log";
import { AgentWork } from "@mokly/ui/agent-work";
import type { AgentWorkStep } from "@mokly/ui/agent-work";

import { Action } from "../../components/action";
import { AgentIcon } from "../../components/agent-icons";
import { ErrorDetails } from "../../components/error-details";
import type { AgentSessionEvent } from "../../data/agent-sessions";

import { agentCopy, agentName, sandboxLines, stopLines } from "./copy";
import { fileName, logEntries, turnTime } from "./log-model";
import type { LogEntry, TurnStep, TurnView } from "./log-model";
import { replyBlocks } from "./reply-blocks";
import { stepVerb } from "./steps";
import { offersRetry } from "./turn-retry";

/**
 * A session's log: the member's messages, the line of each end of the
 * sandbox, and each turn as its work, its reply and its end. The changed
 * files' chips draw no diff: the diffs milestone adds the diff of each file.
 */

/** The steps of a turn's work as the work fold draws them. */
function workSteps(steps: readonly TurnStep[]): AgentWorkStep[] {
  return steps.map((step) =>
    step.kind === "message"
      ? {
          kind: "message",
          glyph: <AgentIcon name="message" size={13} />,
          text: step.text,
        }
      : {
          kind: "call",
          tool: step.tool,
          glyph: <AgentIcon name={step.tool} size={13} />,
          verb: stepVerb(step),
          target: step.target,
        },
  );
}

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
 * A turn's end: its time and files, its stop line, or its failure, with the
 * error's message in a closed Details, and Try again only where a new
 * message can help.
 */
function TurnEnd({
  turn,
  onRetry,
}: {
  turn: TurnView;
  onRetry: (() => void) | undefined;
}): ReactNode {
  const end = turn.end;
  if (!end) return <RunningTime since={turn.startedAt} />;
  // The line of a sandbox's end follows in its own event.
  if (end.cause === "sandbox") return null;
  if (end.cause !== null) return <AgentNote>{stopLines[end.cause]}</AgentNote>;
  if (end.state === "failed")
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
  return (
    <AgentTurnFoot
      time={turnTime(end.durationMs)}
      fileGlyph={<AgentIcon name="file" size={13} />}
      files={end.files.map((file) => ({
        key: file.path,
        name: fileName(file.path),
        added: file.added,
        removed: file.removed,
        label: agentCopy.changes(fileName(file.path), file.added, file.removed),
      }))}
    />
  );
}

/** One turn: what Claude said first, its work, its reply and its end. */
function Turn({
  turn,
  onRetry,
}: {
  turn: TurnView;
  onRetry: (() => void) | undefined;
}) {
  const [open, setOpen] = useState<boolean | undefined>(undefined);
  const steps = workSteps(turn.steps);
  const calls = turn.steps.filter((step) => step.kind === "call").length;
  return (
    <>
      {turn.lead.map((text, index) => (
        <AgentReply key={index} who={agentName} blocks={replyBlocks(text)} />
      ))}
      {steps.length > 0 && (
        <AgentWork
          summary={agentCopy.work(calls, steps.length - calls)}
          disclosureGlyph={<AgentIcon name="disclosure" size={14} />}
          who={agentName}
          steps={steps}
          open={open ?? turn.end === undefined}
          onOpenChange={setOpen}
        />
      )}
      {turn.reply !== undefined && (
        <AgentReply who={agentName} blocks={replyBlocks(turn.reply)} />
      )}
      <TurnEnd turn={turn} onRetry={onRetry} />
    </>
  );
}

function Entry({
  entry,
  onRetry,
}: {
  entry: LogEntry;
  onRetry: ((messages: readonly string[]) => void) | undefined;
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
        />
      );
    }
  }
}

/**
 * The log of one session. `onRetry` sends the messages that started a failed
 * turn again, oldest first, for the session's starter only.
 */
export function SessionLog({
  events,
  readerId,
  onRetry,
  children,
}: {
  events: readonly AgentSessionEvent[];
  readerId: string;
  onRetry: ((messages: readonly string[]) => void) | undefined;
  /** What follows the events, such as the start of the sandbox. */
  children?: ReactNode;
}) {
  return (
    <AgentLog label={agentCopy.log}>
      {logEntries(events, readerId).map((entry) => (
        <Entry key={entry.key} entry={entry} onRetry={onRetry} />
      ))}
      {children}
    </AgentLog>
  );
}
