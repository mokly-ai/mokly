/**
 * A turn's work in one fold: a native disclosure whose line gives the host's
 * count of the turn's tool calls and messages, with one glyph for each tool
 * that the turn used, in the order of first use. Its list holds every step in
 * order: a tool call as its glyph, verb and target, and a message between the
 * calls as its glyph and words on one line, cut with an ellipsis. The host
 * holds whether the fold is open, such as open while its turn runs, and
 * receives each toggle of the reader. The disclosure opens and closes without
 * a script, so a static depiction draws it as it is.
 */

import type { ReactNode } from "react";

import { AgentGlyph, AgentHiddenText } from "../agent-shared/agent-shared.js";

/** One step of the work: a tool call, or a message between the calls. */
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
    };

/** The glyph of each tool that the steps used, once, in the order of use. */
function toolGlyphs(
  steps: readonly AgentWorkStep[],
): { tool: string; glyph: ReactNode }[] {
  const tools = new Map<string, ReactNode>();
  for (const step of steps)
    if (step.kind === "call" && !tools.has(step.tool))
      tools.set(step.tool, step.glyph);
  return [...tools].map(([tool, glyph]) => ({ tool, glyph }));
}

/** One step of the list. */
function Step({ step, who }: { step: AgentWorkStep; who: string }) {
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

export function AgentWork({
  disclosureGlyph,
  onOpenChange,
  open,
  steps,
  summary,
  who,
}: {
  /** The host's glyph that turns while the fold opens, such as a chevron. */
  disclosureGlyph: ReactNode;
  /** Receives the fold's open state after each toggle. */
  onOpenChange?: ((open: boolean) => void) | undefined;
  /** Whether the fold shows its list. */
  open: boolean;
  /** The steps in the order that they ran. */
  steps: readonly AgentWorkStep[];
  /** The fold's line, such as "7 tool calls, 2 messages". */
  summary: string;
  /** The agent's name, which assistive technology hears before a message. */
  who: string;
}) {
  return (
    <details
      className="mbk-agent-work mbk-reset"
      onToggle={(event) => onOpenChange?.(event.currentTarget.open)}
      open={open}
    >
      <summary className="mbk-agent-work-line mbk-reset">
        <span
          aria-hidden="true"
          className="mbk-agent-glyph mbk-agent-work-mark mbk-reset"
        >
          {disclosureGlyph}
        </span>
        <span className="mbk-reset">{summary}</span>
        <span className="mbk-agent-work-tools mbk-reset">
          {toolGlyphs(steps).map(({ glyph, tool }) => (
            <AgentGlyph key={tool}>{glyph}</AgentGlyph>
          ))}
        </span>
      </summary>
      <ul className="mbk-agent-steps mbk-reset">
        {steps.map((step, index) => (
          <Step key={index} step={step} who={who} />
        ))}
      </ul>
    </details>
  );
}
