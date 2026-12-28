/**
 * The steps of a turn's work, or of a child thread in it, in order: a tool
 * call as its glyph, verb and target, a message between the calls as its
 * glyph and words on one line, cut with an ellipsis, and a child thread, such
 * as a subagent's, as the host draws it, under the step that started it. The
 * work's fold and a thread's fold both list their steps through it.
 */

import type { ReactNode } from "react";

import { AgentGlyph, AgentHiddenText } from "../agent-shared/agent-shared.js";
import { PlainList } from "../plain-list/plain-list.js";

/** One step of the work: a tool call, a message, or a child thread. */
export type AgentWorkStep =
  | {
      readonly kind: "call";
      /** The tool's key, such as `read`: one glyph shows for each tool. */
      readonly tool: string;
      /** The host's glyph of the tool. */
      readonly glyph: ReactNode;
      /** What the call did, such as "Read". */
      readonly verb: string;
      /** What it did it to, such as a path. */
      readonly target: string;
    }
  | {
      readonly kind: "message";
      /** The host's message glyph. */
      readonly glyph: ReactNode;
      readonly text: string;
    }
  | {
      readonly kind: "thread";
      /**
       * The host's child thread, such as the `AgentThread` of a subagent,
       * which stands under the step that started it.
       */
      readonly thread: ReactNode;
    };

/** One step of the list. */
function Step({ step, who }: { step: AgentWorkStep; who: string }) {
  if (step.kind === "thread")
    return <li className="mbk-agent-thread-step mbk-reset">{step.thread}</li>;
  if (step.kind === "message")
    return (
      <li className="mbk-agent-step mbk-agent-message mbk-reset">
        <AgentGlyph>{step.glyph}</AgentGlyph>
        <span className="mbk-agent-message-text mbk-reset">
          <AgentHiddenText>{who}: </AgentHiddenText>
          {step.text}
        </span>
      </li>
    );
  return (
    <li className="mbk-agent-step mbk-agent-call mbk-reset">
      <AgentGlyph>{step.glyph}</AgentGlyph>
      <span className="mbk-agent-call-verb mbk-reset">{step.verb}</span>
      <code className="mbk-agent-call-target mbk-reset">{step.target}</code>
    </li>
  );
}

/**
 * The list of the steps, which an indent guide rules, and after them what a
 * fold adds as items of its own, such as a thread's reply.
 */
export function AgentSteps({
  children,
  steps,
  who,
}: {
  /** The items after the steps. */
  children?: ReactNode;
  steps: readonly AgentWorkStep[];
  /** The agent's name, which assistive technology hears before a message. */
  who: string;
}) {
  return (
    <PlainList className="mbk-agent-steps">
      {steps.map((step, index) => (
        <Step key={index} step={step} who={who} />
      ))}
      {children}
    </PlainList>
  );
}
