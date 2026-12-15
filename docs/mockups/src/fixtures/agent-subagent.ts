import { turnFiles } from "./agent-files";
import { runningTurn, turn } from "./agent-session";
import type {
  FinishedTurnFacts,
  ReplyPart,
  WorkStep,
  WorkSteps,
} from "./agent-session";

/**
 * Mockup-only facts of Cal's first turn as it runs with a subagent: Claude
 * makes the edits of the turn that the canonical drawing shows, and then
 * hands the check of Home in light and dark to a subagent, whose thread the
 * log shows read-only under the step that started it. The turn pushes
 * nothing. Never import these into the app.
 */

/** A subagent's thread: its description, its steps and its reply. */
export interface SubagentThread {
  /** What Claude asked of the subagent, or null where the runner gives none. */
  description: string | null;
  steps: WorkSteps;
  /** The subagent's reply, once its thread ended. */
  reply?: readonly ReplyPart[];
}

/**
 * One step of the work of a turn that started a subagent: a step of the
 * turn's own thread, or the subagent's thread, which stands under the step
 * that started it.
 */
export type ParentStep = WorkStep | { kind: "thread"; thread: SubagentThread };

/** A finished turn whose work started a subagent. */
export interface SubagentTurnFacts extends Omit<FinishedTurnFacts, "steps"> {
  steps: readonly ParentStep[];
}

/**
 * The step that starts a subagent, as the runner reports Claude's Agent
 * tool: a step of the run kind, whose target is the tool's name, because
 * the tool's input names no path.
 */
const agentCall = {
  kind: "run",
  verb: "Ran",
  target: "Agent",
} as const satisfies WorkStep;

/** The subagent that checks Home in light and dark, after its thread ended. */
export const screenCheck = {
  description: "Check Home in light and dark",
  steps: [
    { kind: "view", verb: "Rendered", target: "home · Desktop · Light" },
    { kind: "view", verb: "Rendered", target: "home · Desktop · Dark" },
    { kind: "view", verb: "Rendered", target: "home · Mobile · Light" },
  ],
  reply: [
    "The Get started button is primary and 160 px wide in each view, and ",
    { code: ".hero-action" },
    " keeps its height.",
  ],
} as const satisfies SubagentThread;

/** The turn's steps before the step that starts its subagent. */
const edits = [
  { kind: "message", text: runningTurn.said },
  { kind: "read", verb: "Read", target: "src/screens/home.tsx" },
  { kind: "read", verb: "Read", target: "src/styles/hero.css" },
  { kind: "edit", verb: "Edited", target: "src/screens/home.tsx" },
  { kind: "edit", verb: "Edited", target: "src/styles/hero.css" },
  {
    kind: "message",
    text: "Both edits are in. A subagent checks Home in light and dark.",
  },
] as const satisfies readonly WorkStep[];

/** Cal's first turn, finished, with the thread of the subagent that it started. */
export const subagentTurn: SubagentTurnFacts = {
  prompt: turn.prompt,
  steps: [...edits, agentCall, { kind: "thread", thread: screenCheck }],
  reply: "Done. The hero’s Get started button is now primary and 160 px wide.",
  points: [],
  time: "2m 6s",
  files: turnFiles,
};

/** The same turn, whose subagent the runner gave no description. */
export const untitledTurn: SubagentTurnFacts = {
  ...subagentTurn,
  steps: [
    ...edits,
    agentCall,
    { kind: "thread", thread: { ...screenCheck, description: null } },
  ],
};

/**
 * The same turn while its subagent runs: Cal's message, its work so far,
 * the step that started the subagent, which runs while its thread runs, and
 * the thread's steps so far, the last of which runs.
 */
export const runningSubagent = {
  prompt: turn.prompt,
  said: runningTurn.said,
  steps: [
    ...edits.slice(1),
    { ...agentCall, verb: "Running" },
    {
      kind: "thread",
      thread: {
        description: screenCheck.description,
        steps: [
          screenCheck.steps[0],
          { kind: "view", verb: "Rendering", target: "home · Desktop · Dark" },
        ],
      },
    },
  ],
  time: "1m 31s",
} as const satisfies {
  prompt: string;
  said: string;
  steps: readonly ParentStep[];
  time: string;
};
