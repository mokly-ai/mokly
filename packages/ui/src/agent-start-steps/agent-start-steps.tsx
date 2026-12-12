/**
 * The start of a branch's sandbox in the log: its title, such as "Starting
 * the sandbox", on the muted surface, then its steps in order, each done,
 * running or waiting, with the host's glyph of its state. The steps are
 * busy while they run, so assistive technology waits for them.
 */

import type { ReactNode } from "react";

import { AgentGlyph } from "../agent-shared/agent-shared.js";

/** The state of one step of the start. */
export type AgentStepState = "done" | "running" | "waiting";

/** One step of the start, such as "Installing dependencies". */
export interface AgentStartStep {
  label: string;
  state: AgentStepState;
}

export function AgentStartSteps({
  glyphs,
  steps,
  title,
}: {
  /**
   * The host's glyph of each state, such as a check, a spinner and a circle.
   * The title takes the running glyph.
   */
  glyphs: Readonly<Record<AgentStepState, ReactNode>>;
  /** The steps in order. */
  steps: readonly AgentStartStep[];
  title: string;
}) {
  return (
    <div aria-busy="true" className="mbk-agent-start mbk-reset">
      <p className="mbk-agent-start-title mbk-reset">
        <AgentGlyph>{glyphs.running}</AgentGlyph>
        {title}
      </p>
      <ol className="mbk-agent-start-steps mbk-reset">
        {steps.map((step) => (
          <li
            className="mbk-agent-start-step mbk-reset"
            data-step={step.state}
            key={step.label}
          >
            <AgentGlyph>{glyphs[step.state]}</AgentGlyph>
            {step.label}
          </li>
        ))}
      </ol>
    </div>
  );
}
