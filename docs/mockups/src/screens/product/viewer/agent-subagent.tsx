import { AgentPrompt } from "@mokly/ui/agent-log";
import type { AgentReplyBlock } from "@mokly/ui/agent-log";
import { AgentThread, AgentWork } from "@mokly/ui/agent-work";
import type { AgentWorkStep } from "@mokly/ui/agent-work";

import { agentCopy } from "../../../fixtures/agent-copy";
import { runningSubagent } from "../../../fixtures/agent-subagent";
import type {
  ParentStep,
  SubagentThread,
  SubagentTurnFacts,
} from "../../../fixtures/agent-subagent";
import { AgentGlyph } from "../agent-icons";

import { TurnFoot } from "./agent-files";
import { TurnReply, TurnWorking, workStep } from "./agent-log";
import { useSessionAgent } from "./agent-session-agent";

/**
 * A turn of Cal's session whose work started a subagent, in the package's
 * parts. The subagent's thread is a fold of its own in the turn's work,
 * under the step that started it: its glyph, its description, or Subagent
 * where it has none, and the count of its steps on its line, and, open, its
 * steps and then its reply in full. The thread is read-only, so it holds no
 * control. It is open while it runs and folds when it ends, as the turn's
 * work does, and the reader opens or folds it.
 */

/**
 * The count of a list's tool calls and messages, as the turn's line gives
 * it. A thread in the list is no step of the list's own, so it counts in its
 * own line.
 */
function counted(steps: readonly ParentStep[]): string {
  const own = steps.filter((step) => step.kind !== "thread");
  const calls = own.filter((step) => step.kind !== "message").length;
  return agentCopy.work(calls, own.length - calls);
}

/**
 * A subagent's thread, read-only. Assistive technology hears Subagent
 * before a description, and a thread with no description says Subagent.
 */
function SubagentFold({
  thread,
  open,
}: {
  thread: SubagentThread;
  open: boolean;
}) {
  const reply: readonly AgentReplyBlock[] | undefined =
    thread.reply === undefined
      ? undefined
      : [{ kind: "paragraph", parts: thread.reply }];
  const agent = useSessionAgent();
  return (
    <AgentThread
      disclosureGlyph={<AgentGlyph name="disclosure" size={14} />}
      glyph={<AgentGlyph name="agent" size={13} />}
      {...(thread.description === null ? {} : { kind: agentCopy.subagent })}
      title={thread.description ?? agentCopy.subagent}
      summary={counted(thread.steps)}
      steps={thread.steps.map(workStep)}
      {...(reply === undefined ? {} : { reply })}
      who={agent}
      open={open}
    />
  );
}

/**
 * A turn's work, whose list holds the subagent's thread under the step that
 * started it, with the thread `threadOpen` or folded. The reader opened the
 * work of an ended turn, and a running turn's work is open.
 */
function ParentWork({
  steps,
  threadOpen,
}: {
  steps: readonly ParentStep[];
  threadOpen: boolean;
}) {
  const agent = useSessionAgent();
  return (
    <AgentWork
      summary={counted(steps)}
      disclosureGlyph={<AgentGlyph name="disclosure" size={14} />}
      who={agent}
      steps={steps.map((step): AgentWorkStep =>
        step.kind === "thread"
          ? {
              kind: "thread",
              thread: <SubagentFold thread={step.thread} open={threadOpen} />,
            }
          : workStep(step),
      )}
      open
    />
  );
}

/**
 * The finished turn, whose work the reader opened: the message, the work
 * with the subagent's thread open or folded, the reply, its time and its
 * files.
 */
export function SubagentTurn({
  facts,
  threadOpen,
}: {
  facts: SubagentTurnFacts;
  threadOpen: boolean;
}) {
  return (
    <>
      <AgentPrompt who="You">{facts.prompt}</AgentPrompt>
      <ParentWork steps={facts.steps} threadOpen={threadOpen} />
      <TurnReply text={facts.reply} points={facts.points} />
      <TurnFoot time={facts.time} files={facts.files} />
    </>
  );
}

/**
 * The same turn while its subagent runs: what Claude said first, its open
 * work with the step that started the subagent and the subagent's thread,
 * open, with its steps so far, and Working with the time.
 */
export function RunningSubagentTurn() {
  return (
    <>
      <AgentPrompt who="You">{runningSubagent.prompt}</AgentPrompt>
      <TurnReply text={runningSubagent.said} />
      <ParentWork steps={runningSubagent.steps} threadOpen />
      <TurnWorking time={runningSubagent.time} />
    </>
  );
}
