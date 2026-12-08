import { agentCopy } from "../../../fixtures/agent-copy";
import type { ChangedFile } from "../../../fixtures/agent-files";
import {
  agentName,
  alexTurn,
  runningTurn,
  sessions,
  start,
  turn,
} from "../../../fixtures/agent-session";
import type {
  FinishedTurnFacts,
  WorkSteps,
} from "../../../fixtures/agent-session";
import { failureReference } from "../../../fixtures/product-states";
import { Action } from "../page-parts";

import { TurnFoot } from "./agent-files";
import {
  AgentFailure,
  AgentNote,
  AgentPrompt,
  AgentText,
  AgentWork,
  AgentWorking,
  StartSteps,
} from "./agent-log";

/**
 * The turns of a session's log, as the drawings show them. Each starts with
 * the member's message, and Claude answers under it with its work in one
 * group, its reply, and, once the turn is done, the turn's time and a chip
 * for each changed file.
 */

/** Who sent the messages of the drawn turn, as a screen reader hears it. */
type Sender = "You" | (string & {});

/** The member's message of the drawn turn. */
function Prompt({ who }: { who: Sender }) {
  return <AgentPrompt who={who}>{turn.prompt}</AgentPrompt>;
}

/**
 * A turn that finished: the message, its folded work, the reply, its time
 * and its files. `facts` is Cal's first turn, or Alex's, and `openDiff`
 * names the file whose diff shows under the turn.
 */
export function FinishedTurn({
  who = "You",
  facts = turn,
  openDiff,
}: {
  who?: Sender;
  facts?: FinishedTurnFacts;
  openDiff?: ChangedFile["name"];
}) {
  return (
    <>
      <AgentPrompt who={who}>{facts.prompt}</AgentPrompt>
      <AgentWork steps={facts.steps} open={false} />
      <AgentText agent={agentName} text={facts.reply} points={facts.points} />
      <TurnFoot
        time={facts.time}
        files={facts.files}
        {...(openDiff === undefined ? {} : { openDiff })}
      />
    </>
  );
}

/**
 * A turn that runs: what Claude said first, its open group with the steps so
 * far, the last of which runs, and Working with the time.
 */
export function RunningTurn() {
  return (
    <>
      <Prompt who="You" />
      <AgentText agent={agentName} text={runningTurn.said} />
      <AgentWork steps={runningTurn.steps} open />
      <AgentWorking time={runningTurn.time} />
    </>
  );
}

/**
 * The steps that a turn cut short had run: the first steps of the running
 * turn, its two reads.
 */
const readSteps = [
  runningTurn.steps[0],
  runningTurn.steps[1],
] as const satisfies WorkSteps;

/**
 * Who stopped a turn: its member, or Mokly at the longest time that a turn
 * runs, at the end of the workspace's sandbox time, or at spent Mokly
 * credits.
 */
export type TurnStop = "member" | "limit" | "minutes" | "credits";

/**
 * The note under a stopped turn, which says who stopped it: the starter, or
 * Mokly at the 2-hour limit, when the session minutes ran out or when the
 * Mokly credits ran out.
 */
const stopNotes = {
  member: agentCopy.stopped,
  limit: agentCopy.capped,
  minutes: agentCopy.minutesOut,
  credits: agentCopy.creditsOut,
} as const satisfies Record<TurnStop, string>;

/**
 * A turn that stopped: what Claude said, its work so far folded, and the
 * note that says who stopped it. The group counts only the steps that it
 * lists, because the log shows what Claude said above it. The composer is
 * ready again.
 */
export function StoppedTurn({ by }: { by: TurnStop }) {
  return (
    <>
      <Prompt who="You" />
      <AgentText agent={agentName} text={runningTurn.said} />
      <AgentWork steps={readSteps} open={false} />
      <AgentNote>{stopNotes[by]}</AgentNote>
    </>
  );
}

/** A turn that failed after its reads, with the one way to try again. */
export function FailedTurn() {
  return (
    <>
      <Prompt who="You" />
      <AgentWork steps={readSteps} open={false} />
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

/**
 * The first message of a new branch, while its sandbox starts: the steps of
 * the start, the one that runs named as the wait.
 */
export function StartingTurn() {
  return (
    <>
      <Prompt who="You" />
      <StartSteps steps={start.steps} running={start.running} />
    </>
  );
}

/**
 * Alex's turn in his own session, which Cal follows while it runs: Alex's
 * message, what Claude said, its open group and Working.
 */
export function AlexTurn() {
  return (
    <>
      <AgentPrompt who={sessions.dark.starter}>{alexTurn.prompt}</AgentPrompt>
      <AgentText agent={agentName} text={alexTurn.said} />
      <AgentWork steps={alexTurn.steps} open />
      <AgentWorking time={alexTurn.time} />
    </>
  );
}
