import type { StepStates } from "@mokly/ui/step-list";

import { cloudCopy } from "../../../fixtures/cloud-machine";
import { AgentGlyph } from "../agent-icons";

/**
 * The glyph and the word of each state of a setup step, which the stage's
 * start card and the bar's status share.
 */
export const setupStepStates: StepStates = {
  glyphs: {
    done: <AgentGlyph name="done" size={13} />,
    running: <AgentGlyph name="running" size={14} />,
    waiting: <AgentGlyph name="next" size={13} />,
  },
  words: cloudCopy.stepStates,
};
