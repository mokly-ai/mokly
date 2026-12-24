import type { AgentStepState } from "@mokly/ui/agent-start-steps";

import type { AgentBranch } from "../api/types";

import { viewSandboxCopy } from "./view-sandbox-copy";

type ReportedStep = AgentBranch["sandbox"]["step"];

/** One step of a cloud machine's start, as the stage and the bar draw it. */
export interface SetupStep {
  label: string;
  state: AgentStepState;
}

/**
 * The step that runs, by its place in the reader's order. The clone runs until
 * a read says otherwise. The server prepares the live screens, reports
 * `starting-screens`, and then installs, so both reports are the install to a
 * reader. A read that names no step has done them all, and waits for the live
 * screens. So the steps never go back.
 */
function runningStep(step: ReportedStep | undefined): number {
  switch (step) {
    case undefined:
    case "cloning":
      return 0;
    case "starting-screens":
    case "installing":
      return 1;
    case null:
      return 2;
  }
}

/**
 * The setup steps of a start, done up to the one that runs and waiting after
 * it. `step` is what the newest read reports, or undefined before the first.
 */
export function setupSteps(
  repository: string,
  step: ReportedStep | undefined,
): readonly SetupStep[] {
  const running = runningStep(step);
  const { cloning, installing, screens } = viewSandboxCopy.steps;
  return [cloning(repository), installing, screens].map((label, index) => ({
    label,
    state: index < running ? "done" : index === running ? "running" : "waiting",
  }));
}
