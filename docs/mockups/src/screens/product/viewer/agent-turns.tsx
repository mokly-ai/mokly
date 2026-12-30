import type { ReactNode } from "react";

import { AgentNote, AgentPrompt } from "@mokly/ui/agent-log";

import { agentCopy } from "../../../fixtures/agent-copy";
import { turnFiles } from "../../../fixtures/agent-files";
import type { ChangedFile } from "../../../fixtures/agent-files";
import {
  alexTurn,
  runningTurn,
  sessions,
  startingTime,
  turn,
  turnError,
} from "../../../fixtures/agent-session";
import type {
  FinishedTurnFacts,
  WorkSteps,
} from "../../../fixtures/agent-session";
import { Action } from "../page-parts";

import { TurnFoot } from "./agent-files";
import type { OpenDiff } from "./agent-files";
import { TurnFailure, TurnReply, TurnWork, TurnWorking } from "./agent-log";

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
 * A turn that finished: the message, with the chips of its `attachments`
 * under it where it has some, its folded work, the reply, its time and its
 * files. `facts` is Cal's first turn, Alex's, or a later turn, and `open`
 * names the file whose diff shows under the turn, with what it shows.
 */
export function FinishedTurn({
  who = "You",
  facts = turn,
  open,
  attachments,
}: {
  who?: Sender;
  facts?: FinishedTurnFacts;
  open?: OpenDiff;
  attachments?: ReactNode;
}) {
  return (
    <>
      <AgentPrompt who={who}>{facts.prompt}</AgentPrompt>
      {attachments}
      <TurnWork steps={facts.steps} open={false} />
      <TurnReply text={facts.reply} points={facts.points} />
      <TurnFoot
        time={facts.time}
        files={facts.files}
        {...(open === undefined ? {} : { open })}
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
      <TurnReply text={runningTurn.said} />
      <TurnWork steps={runningTurn.steps} open />
      <TurnWorking time={runningTurn.time} />
    </>
  );
}

/**
 * The steps that a turn cut short had run: the first steps of the running
 * turn, its two reads.
 */
export const readSteps = [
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
 * The steps of the turn that Cal stopped: the two reads, then the edit of the
 * screen, which the runner reports as the turn's one changed file.
 */
const editSteps = [
  ...readSteps,
  { kind: "edit", verb: "Edited", target: "src/screens/home.tsx" },
] as const satisfies WorkSteps;

/**
 * What a stopped turn had done: its steps, and, when it changed files, the
 * foot of its time and a chip for each changed file.
 */
interface StoppedWork {
  steps: WorkSteps;
  foot?: { time: string; files: readonly ChangedFile[] };
}

/**
 * The work of each stopped turn: Cal's turn had edited the screen, so its
 * foot shows the edited file's chip, and the turns that Mokly stopped had
 * only read.
 */
const stoppedWork: Record<TurnStop, StoppedWork> = {
  member: { steps: editSteps, foot: { time: "38s", files: [turnFiles[0]] } },
  limit: { steps: readSteps },
  minutes: { steps: readSteps },
  credits: { steps: readSteps },
};

/**
 * A turn that stopped: what Claude said, its work so far folded, the note
 * that says who stopped it, and then, when it changed files, the foot of a
 * finished turn with its time and the chips. The group counts only the steps
 * that it lists, because the log shows what Claude said above it. The
 * composer is ready again.
 */
export function StoppedTurn({ by }: { by: TurnStop }) {
  const work = stoppedWork[by];
  return (
    <>
      <Prompt who="You" />
      <TurnReply text={runningTurn.said} />
      <TurnWork steps={work.steps} open={false} />
      <AgentNote>{stopNotes[by]}</AgentNote>
      {work.foot && <TurnFoot time={work.foot.time} files={work.foot.files} />}
    </>
  );
}

/**
 * A turn that failed after its reads, with the one way to try again and the
 * runner's message in Details.
 */
export function FailedTurn() {
  return (
    <>
      <Prompt who="You" />
      <TurnWork steps={readSteps} open={false} />
      <TurnFailure
        title={agentCopy.failed.title}
        error={turnError}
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
 * The first message of a new branch, while its sandbox starts: Working, as in
 * a running turn, with the time since the message.
 */
export function StartingTurn({ prompt }: { prompt?: string }) {
  return (
    <>
      {prompt === undefined ? (
        <Prompt who="You" />
      ) : (
        <AgentPrompt who="You">{prompt}</AgentPrompt>
      )}
      <TurnWorking time={startingTime} />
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
      <TurnReply text={alexTurn.said} />
      <TurnWork steps={alexTurn.steps} open />
      <TurnWorking time={alexTurn.time} />
    </>
  );
}
