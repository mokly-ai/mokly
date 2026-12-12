import type { AgentToolKind } from "../../data/agent-sessions";

import type { TurnStep } from "./turn-steps";

/**
 * The verb of each kind of step: its form while the step runs, and its form
 * once it is done, such as "Editing" and "Edited". A step of another kind
 * says the tool's own name.
 */
const verbs = {
  read: { running: "Reading", done: "Read" },
  search: { running: "Searching", done: "Searched" },
  create: { running: "Creating", done: "Created" },
  edit: { running: "Editing", done: "Edited" },
  run: { running: "Running", done: "Ran" },
  computer: { running: "Viewing", done: "Viewed" },
} as const satisfies Record<Exclude<AgentToolKind, "other">, object>;

/** What a step of a turn's work says before its target. */
export function stepVerb(step: Extract<TurnStep, { kind: "call" }>): string {
  if (step.tool === "other") return step.name;
  return step.state === "running"
    ? verbs[step.tool].running
    : verbs[step.tool].done;
}
