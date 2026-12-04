import type { ReactNode } from "react";

import { ErrorDetails } from "../../../components/error-details";
import { agentCopy } from "../../../fixtures/agent-copy";
import type {
  ReplyPart,
  ToolCall,
  ToolKind,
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
export function kindsOf(calls: readonly ToolCall[]): ToolKind[] {
  return [...new Set(calls.map((call) => call.kind))];
}

/**
 * A turn's work in one group: a disclosure that counts the tool calls and
 * the messages, with the glyph of each kind of tool. It is open while the
 * turn runs, and lists the calls so far, the last of which runs.
 */
export function AgentWork({
  calls,
  messages,
  kinds,
  rows,
}: {
  calls: number;
  messages: number;
  kinds: readonly ToolKind[];
  /** The calls that an open group lists. Without them, the group is closed. */
  rows?: readonly ToolCall[];
}) {
  return (
    <details className="fo-agent-work" open={rows !== undefined}>
      <summary className="fo-agent-work-line">
        <AgentGlyph name="disclosure" size={14} />
        <span>{agentCopy.work(calls, messages)}</span>
        <span className="fo-agent-work-kinds">
          {kinds.map((kind) => (
            <AgentGlyph key={kind} name={kind} size={13} />
          ))}
        </span>
      </summary>
      {rows !== undefined && (
        <ul className="fo-agent-calls">
          {rows.map((call) => (
            <li key={call.verb + call.target} className="fo-agent-call">
              <AgentGlyph name={call.kind} size={13} />
              <span className="fo-agent-call-verb">{call.verb}</span>
              <code className="fo-agent-call-target">{call.target}</code>
            </li>
          ))}
        </ul>
      )}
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
