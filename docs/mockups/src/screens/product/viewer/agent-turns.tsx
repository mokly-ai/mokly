import {
  agentCopy,
  changedFiles,
  publishCopy,
  session,
  turn,
  update,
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
 * the member's message, and the agent answers beside it with its steps, a
 * diff for each file it changed, and its reply.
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
  return <AgentPrompt who={who}>{turn.prompt}</AgentPrompt>;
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
 * Who stopped a turn: its member, or Mokly at the longest time that a turn
 * runs.
 */
export type TurnStop = "member" | "limit";

/** The note under a stopped turn, which says who stopped it. */
const stopNotes = {
  member: agentCopy.stopped,
  limit: agentCopy.capped,
} as const satisfies Record<TurnStop, string>;

/**
 * A turn that runs: the steps so far with the one that runs, and the reply
 * as far as it streamed. `stopped` ends it where its member or the time
 * limit stopped it.
 */
export function RunningTurn({
  who = "You",
  stopped,
}: {
  who?: Sender;
  stopped?: TurnStop;
}) {
  return (
    <>
      <Prompt who={who} />
      <AgentReply agent={session.agent}>
        <AgentSteps
          steps={turn.steps.slice(0, 1)}
          {...(stopped === undefined ? { running: turn.running } : {})}
        />
        <ReplyText streaming={stopped === undefined}>{turn.streamed}</ReplyText>
      </AgentReply>
      {stopped !== undefined && <AgentNote>{stopNotes[stopped]}</AgentNote>}
    </>
  );
}

/**
 * Update session as a turn: the member's request names the branch's new
 * commit, and the agent moves the change onto it and resolves the overlap,
 * with a diff of the file that overlapped. While it runs, the overlap's step
 * runs and the reply streams.
 */
export function UpdateTurn({ running = false }: { running?: boolean }) {
  return (
    <>
      <AgentPrompt who="You">
        {publishCopy.moved.action} to <code>{update.head}</code>
      </AgentPrompt>
      <AgentReply agent={session.agent}>
        <AgentSteps
          steps={running ? update.steps.slice(0, 1) : update.steps}
          {...(running ? { running: update.running } : {})}
        />
        {!running && <FileDiff file={update.file} />}
        <ReplyText streaming={running}>
          {running ? update.streamed : update.reply}
        </ReplyText>
      </AgentReply>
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
