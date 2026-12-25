import type { StepStates } from "@mokly/ui/step-list";

import { AgentIcon } from "../components/agent-icons";

import { stepWords } from "./build-copy";

/**
 * The glyph and the word of each state of a setup step, which the stage's
 * start card and the bar's status share.
 */
export const setupStepStates: StepStates = {
  glyphs: {
    done: <AgentIcon name="done" size={13} />,
    running: <AgentIcon name="running" size={14} />,
    waiting: <AgentIcon name="next" size={13} />,
  },
  words: stepWords,
};
