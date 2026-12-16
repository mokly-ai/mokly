import type { ReactNode } from "react";

import { AgentFailure, AgentReply, AgentWorking } from "@mokly/ui/agent-log";
import type { AgentReplyBlock } from "@mokly/ui/agent-log";
import { AgentStartSteps } from "@mokly/ui/agent-start-steps";
import { AgentWork } from "@mokly/ui/agent-work";
import type { AgentWorkStep } from "@mokly/ui/agent-work";

import { ErrorDetails } from "../../../components/error-details";
import { agentCopy } from "../../../fixtures/agent-copy";
import type {
  ReplyPart,
  WorkStep,
  WorkSteps,
} from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";

import { useSessionAgent } from "./agent-session-agent";

/**
 * The parts of a session's log that the drawings fill from their fixtures,
 * in the order a turn adds them: the agent's reply, the work that the agent
 * reports as one fold of tool calls and messages, Working, the start of the
 * sandbox and a failed turn. Each is the package's part, with the panel's
 * glyphs and words. `agent-files.tsx` draws the turn's foot, its time with a
 * chip for each changed file. The log reads top to bottom, as the runner's
 * events arrive.
 */

/**
 * The agent's text in the log: a paragraph, and the points under it, with
 * the names in them in mono. The screen reader hears the agent's name first.
 */
export function TurnReply({
  text,
  points = [],
}: {
  text: string;
  points?: readonly (readonly ReplyPart[])[];
}) {
  const blocks: AgentReplyBlock[] = [
    { kind: "paragraph", parts: [text] },
    ...(points.length > 0 ? [{ kind: "list", items: points } as const] : []),
  ];
  const agent = useSessionAgent();
  return <AgentReply who={agent} blocks={blocks} />;
}

/** One step of the work with the glyph of its tool, or the message glyph. */
export function workStep(step: WorkStep): AgentWorkStep {
  return step.kind === "message"
    ? {
        kind: "message",
        glyph: <AgentGlyph name="message" size={13} />,
        text: step.text,
      }
    : {
        kind: "call",
        tool: step.kind,
        glyph: <AgentGlyph name={step.kind} size={13} />,
        verb: step.verb,
        target: step.target,
      };
}

/**
 * A turn's work in one fold, whose line counts the tool calls and the
 * messages of its steps, with the glyph of each kind of tool, as
 * Conductive's fold of a turn's work does. A running turn draws it open,
 * with the step that runs last, and an ended turn closed.
 */
export function TurnWork({
  steps,
  open,
}: {
  steps: WorkSteps;
  /** Whether the fold shows its list, as while its turn runs. */
  open: boolean;
}) {
  const calls = steps.filter((step) => step.kind !== "message").length;
  const agent = useSessionAgent();
  return (
    <AgentWork
      summary={agentCopy.work(calls, steps.length - calls)}
      disclosureGlyph={<AgentGlyph name="disclosure" size={14} />}
      who={agent}
      steps={steps.map(workStep)}
      open={open}
    />
  );
}

/** The line that ends a running turn: Working, and how long it has run. */
export function TurnWorking({ time }: { time: string }) {
  return (
    <AgentWorking
      glyph={<AgentGlyph name="running" size={14} />}
      label={agentCopy.working}
      time={time}
    />
  );
}

/** The package's glyph of each state of a step of the start. */
const stepGlyphs = {
  done: <AgentGlyph name="done" size={13} />,
  running: <AgentGlyph name="running" size={14} />,
  waiting: <AgentGlyph name="next" size={13} />,
};

/**
 * The start of the branch's sandbox, a wait: Starting the sandbox, which
 * names it, then its steps, done up to the one that runs and the ones after
 * it waiting their turn.
 */
export function StartSteps({
  steps,
  running,
}: {
  steps: readonly string[];
  running: number;
}) {
  return (
    <AgentStartSteps
      title={agentCopy.starting + "…"}
      glyphs={stepGlyphs}
      steps={steps.map((label, index) => ({
        label,
        state:
          index < running ? "done" : index === running ? "running" : "waiting",
      }))}
    />
  );
}

/**
 * A turn that failed: what failed, the one way to try it again, and the
 * message of its error, which the turn's end gives, in a closed disclosure.
 */
export function TurnFailure({
  title,
  action,
  error,
}: {
  title: string;
  action: ReactNode;
  error?: string;
}) {
  return (
    <AgentFailure
      title={title}
      action={action}
      details={<ErrorDetails details={error} />}
    />
  );
}
