/**
 * A turn's work in one fold: a native disclosure whose line gives the host's
 * count of the turn's tool calls and messages, with one glyph for each tool
 * that the turn used, in the order of first use. Its list holds every step in
 * order: a tool call as its glyph, verb and target, a message between the
 * calls as its glyph and words on one line, cut with an ellipsis, and a child
 * thread, such as a subagent's `AgentThread` of `agent-thread.tsx`, under the
 * step that started it. The host holds whether the fold is open, such as open
 * while its turn runs, and receives each toggle of the reader. The disclosure
 * opens and closes without a script, so a static depiction draws it as it is.
 */

import type { ReactNode } from "react";

import { AgentGlyph } from "../agent-shared/agent-shared.js";

import { AgentSteps, type AgentWorkStep } from "./agent-steps.js";
import { foldToggle } from "./fold-toggle.js";

export type { AgentWorkStep } from "./agent-steps.js";
export { AgentThread } from "./agent-thread.js";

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
  /** Receives the open state that the reader moves the fold to. */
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
      onToggle={foldToggle(open, onOpenChange)}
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
      <AgentSteps steps={steps} who={who} />
    </details>
  );
}
