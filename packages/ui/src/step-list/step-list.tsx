/**
 * The steps of a start in their order, each done, running or waiting. The
 * host's glyph shows the state, and its word says it to assistive technology,
 * which skips the glyph, so a list cannot leave a state out. The step that
 * runs is the current step. The rule of the list removes the markers, and
 * Safari exposes a list without markers as a group, so the list states its
 * role.
 */

import type { ReactNode } from "react";

import { AgentGlyph, AgentHiddenText } from "../agent-shared/agent-shared.js";

/** The state of one step. */
export type StepState = "done" | "running" | "waiting";

/** One step, such as "Installing dependencies". */
export interface Step {
  label: string;
  state: StepState;
}

/** What a host gives for each state of a step. */
export interface StepStates {
  /** The glyph of each state, such as a check, a spinner and a circle. */
  glyphs: Readonly<Record<StepState, ReactNode>>;
  /** The word of each state, such as "Done", that assistive technology reads. */
  words: Readonly<Record<StepState, string>>;
}

export function StepList({
  glyphs,
  steps,
  words,
}: StepStates & {
  /** The steps in order. */
  steps: readonly Step[];
}) {
  return (
    <ol className="mbk-step-list mbk-reset" role="list">
      {steps.map(({ label, state }) => (
        <li
          aria-current={state === "running" ? "step" : undefined}
          className="mbk-step mbk-reset"
          data-step={state}
          key={label}
        >
          <AgentGlyph>{glyphs[state]}</AgentGlyph>
          <span className="mbk-step-label mbk-reset">
            {label}
            <AgentHiddenText>{`, ${words[state]}`}</AgentHiddenText>
          </span>
        </li>
      ))}
    </ol>
  );
}
