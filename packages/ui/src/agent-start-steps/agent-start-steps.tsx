/**
 * The start of a branch's sandbox: its title, such as "Opening live screens",
 * on the muted surface, then its steps, each with the host's glyph of its
 * state and the word that says the state to assistive technology.
 */

import { AgentGlyph } from "../agent-shared/agent-shared.js";
import {
  StepList,
  type Step,
  type StepStates,
} from "../step-list/step-list.js";

export function AgentStartSteps({
  glyphs,
  steps,
  title,
  words,
}: StepStates & {
  /** The steps in order. */
  steps: readonly Step[];
  /** The title, which takes the running glyph. */
  title: string;
}) {
  return (
    <div className="mbk-agent-start mbk-reset">
      <p className="mbk-agent-start-title mbk-reset">
        <AgentGlyph>{glyphs.running}</AgentGlyph>
        {title}
      </p>
      <StepList glyphs={glyphs} steps={steps} words={words} />
    </div>
  );
}
