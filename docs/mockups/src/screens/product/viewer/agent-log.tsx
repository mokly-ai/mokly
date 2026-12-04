import type { ReactNode } from "react";

import { ErrorDetails } from "../../../components/error-details";
import { agentCopy } from "../../../fixtures/agent-copy";
import { agentName } from "../../../fixtures/agent-session";
import type {
  ReplyPart,
  ToolCall,
  ToolKind,
  WorkMessage,
  WorkSteps,
} from "../../../fixtures/agent-session";
import { AgentGlyph } from "../agent-icons";
import { Pending } from "../page-parts";

/**
 * The parts of a session's log, in the order a turn adds them: the member's
 * message, the work that the agent reports as one group of tool calls and
 * messages, and its reply. `agent-files.tsx` draws the turn's foot, its time
 * with a chip for each changed file. The log reads top to bottom, as the
 * runner's events arrive.
 */

/** A line of the log's own, such as a stopped turn's note, in muted ink. */
export function AgentNote({ children }: { children: ReactNode }) {
  return <p className="fo-agent-note">{children}</p>;
}

/** The member's message: an ink bubble at the log's end. */
export function AgentPrompt({
  who,
  children,
}: {
  /** Who sent it, which a screen reader hears first. */
  who: string;
  children: ReactNode;
}) {
  return (
    <div className="fo-agent-prompt">
      <span className="fo-sr-only">{who}: </span>
      {children}
    </div>
  );
}

/** One line of the agent's text, with the names in it in mono. */
function ReplyLine({ parts }: { parts: readonly ReplyPart[] }) {
  return parts.map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <code key={index} className="fo-agent-code-name">
        {part.code}
      </code>
    ),
  );
}

/**
 * The agent's text in the log: a paragraph, and the points under it. The
 * screen reader hears the agent's name first.
 */
export function AgentText({
  agent,
  text,
  points = [],
}: {
  agent: string;
  text: string;
  points?: readonly (readonly ReplyPart[])[];
}) {
  return (
    <div className="fo-agent-text">
      <p>
        <span className="fo-sr-only">{agent}: </span>
        {text}
      </p>
      {points.length > 0 && (
        <ul>
          {points.map((point, index) => (
            <li key={index}>
              <ReplyLine parts={point} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The kinds of tool that some calls used, each once, in the order of use. */
function kindsOf(calls: readonly ToolCall[]): ToolKind[] {
  return [...new Set(calls.map((call) => call.kind))];
}

/** Whether a step of the work is a message, not a tool call. */
function isMessage(step: WorkSteps[number]): step is WorkMessage {
  return step.kind === "message";
}

/**
 * A turn's work in one group: a disclosure whose line counts the tool calls
 * and the messages of its steps, with the glyph of each kind of tool, as
 * Conductive's fold of a turn's work does. Its list holds every step in
 * order: a tool call as its glyph, verb and target, and a message as the
 * message glyph and its words on one line, cut with an ellipsis. A running turn
 * draws it open, with the step that runs last, and an ended turn closed.
 */
export function AgentWork({
  steps,
  open,
}: {
  steps: WorkSteps;
  /** Whether the group shows its list, as while its turn runs. */
  open: boolean;
}) {
  const calls = steps.filter((step) => !isMessage(step));
  const messages = steps.length - calls.length;
  return (
    <details className="fo-agent-work" open={open}>
      <summary className="fo-agent-work-line">
        <AgentGlyph name="disclosure" size={14} />
        <span>{agentCopy.work(calls.length, messages)}</span>
        <span className="fo-agent-work-kinds">
          {kindsOf(calls).map((kind) => (
            <AgentGlyph key={kind} name={kind} size={13} />
          ))}
        </span>
      </summary>
      <ul className="fo-agent-calls">
        {steps.map((step, index) =>
          isMessage(step) ? (
            <li key={index} className="fo-agent-message">
              <AgentGlyph name="message" size={13} />
              <span className="fo-agent-message-text">
                <span className="fo-sr-only">{agentName}: </span>
                {step.text}
              </span>
            </li>
          ) : (
            <li key={index} className="fo-agent-call">
              <AgentGlyph name={step.kind} size={13} />
              <span className="fo-agent-call-verb">{step.verb}</span>
              <code className="fo-agent-call-target">{step.target}</code>
            </li>
          ),
        )}
      </ul>
    </details>
  );
}

/** The line that ends a running turn: Working, and how long it has run. */
export function AgentWorking({ time }: { time: string }) {
  return (
    <p className="fo-agent-working" role="status">
      <AgentGlyph name="running" size={14} />
      <span className="fo-agent-working-label">{agentCopy.working}</span>
      <span className="fo-agent-time">{time}</span>
    </p>
  );
}

/**
 * The start of the branch's sandbox: Starting the sandbox, then its steps,
 * done up to the one that runs, which the wait names, and the ones after it
 * waiting their turn.
 */
export function StartSteps({
  steps,
  running,
}: {
  steps: readonly string[];
  running: number;
}) {
  const state = (index: number) =>
    index < running ? "done" : index === running ? "running" : "next";
  return (
    <Pending label={agentCopy.starting}>
      {(name) => (
        <div className="fo-agent-start">
          <p className="fo-agent-start-title">
            <AgentGlyph name="running" size={14} />
            {name}
          </p>
          <ol className="fo-agent-start-steps">
            {steps.map((step, index) => (
              <li key={step} data-step={state(index)}>
                <AgentGlyph name={state(index)} size={13} />
                {step}
              </li>
            ))}
          </ol>
        </div>
      )}
    </Pending>
  );
}

/**
 * A turn that failed: what failed, the one way to try it again, and the
 * reference Mokly answered with in a closed disclosure.
 */
export function AgentFailure({
  title,
  action,
  reference,
}: {
  title: string;
  action: ReactNode;
  reference?: string;
}) {
  return (
    <div className="fo-agent-failure" role="alert">
      <p className="fo-agent-failure-title">{title}</p>
      <div>{action}</div>
      <ErrorDetails reference={reference} />
    </div>
  );
}
