import {
  agentCopy,
  changedFiles,
  picked,
  session,
  turn,
} from "../../../fixtures/agent-session";
import { failureReference } from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import {
  AgentFailure,
  AgentNote,
  AgentPrompt,
  AgentReply,
  AgentSteps,
  FileDiff,
  ReplyText,
} from "./agent-log";

/**
 * The turns of a session's log, as the drawings show them. Each starts with
 * the member's message, which references the picked element, and the agent
 * answers beside it with its steps, a diff for each file it changed, and its
 * reply.
 */

/** Who sent the messages of the drawn turn, as a screen reader hears it. */
type Sender = "You" | (string & {});

/** Where the session started: the commit of the publication on screen. */
export function StartedNote() {
  return (
    <AgentNote>
      {agentCopy.started} <code>{session.base}</code>
    </AgentNote>
  );
}

/** The member's message of the drawn turn. */
function Prompt({ who }: { who: Sender }) {
  return (
    <AgentPrompt who={who} picked={picked.component}>
      {turn.prompt}
    </AgentPrompt>
  );
}

/** A turn that finished: its steps, a diff for each file, and the reply. */
export function FinishedTurn({ who = "You" }: { who?: Sender }) {
  return (
    <>
      <Prompt who={who} />
      <AgentReply agent={session.agent}>
        <AgentSteps steps={turn.steps} />
        {changedFiles.map((file) => (
          <FileDiff key={file.path} file={file} />
        ))}
        <ReplyText>{turn.reply}</ReplyText>
      </AgentReply>
    </>
  );
}

/**
 * A turn that runs: the steps so far with the one that runs, and the reply
 * as far as it streamed. `stopped` ends it where the member stopped it.
 */
export function RunningTurn({
  who = "You",
  stopped = false,
}: {
  who?: Sender;
  stopped?: boolean;
}) {
  return (
    <>
      <Prompt who={who} />
      <AgentReply agent={session.agent}>
        <AgentSteps
          steps={turn.steps.slice(0, 1)}
          {...(stopped ? {} : { running: turn.running })}
        />
        <ReplyText streaming={!stopped}>{turn.streamed}</ReplyText>
      </AgentReply>
      {stopped && <AgentNote>{agentCopy.stopped}</AgentNote>}
    </>
  );
}

/** A turn that failed after its first step, with the one way to try again. */
export function FailedTurn() {
  return (
    <>
      <Prompt who="You" />
      <AgentReply agent={session.agent}>
        <AgentSteps steps={turn.steps.slice(0, 1)} />
      </AgentReply>
      <AgentFailure
        title={agentCopy.failed.title}
        reference={failureReference}
        action={
          <Action
            instance="agent-try-again"
            label={agentCopy.failed.action}
            tone="secondary"
            size="sm"
            icon="retry"
          />
        }
      />
    </>
  );
}
