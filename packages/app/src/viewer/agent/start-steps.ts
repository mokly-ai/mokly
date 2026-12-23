import type {
  AgentStartStep,
  AgentStepState,
} from "@mokly/ui/agent-start-steps";

import type { AgentBranch } from "../../data/agent-branches";

import { agentCopy } from "./copy";

type SetupStep = NonNullable<AgentBranch["sandbox"]["step"]>;

/** The order of the setup steps that the branch read reports. */
const order: readonly SetupStep[] = [
  "cloning",
  "installing",
  "starting-screens",
];

/**
 * The steps of a sandbox's start, from the branch read's `sandbox.step`: the
 * branch made, then the clone, the dependencies and the live screens, each
 * done up to the step that runs, and waiting after it. Outside the setup
 * steps of a start, the log shows none. An adopted branch has no step for
 * the branch made.
 */
export function startSteps(
  branch: AgentBranch,
  repository: string,
): AgentStartStep[] | undefined {
  const step = branch.sandbox.step;
  if (branch.sandbox.state !== "starting" || step === null) return undefined;
  const running = order.indexOf(step);
  const state = (index: number): AgentStepState =>
    index < running ? "done" : index === running ? "running" : "waiting";
  const words = agentCopy.steps;
  const steps: AgentStartStep[] = [
    { label: words.cloning(repository), state: state(0) },
    { label: words.installing, state: state(1) },
    { label: words.screens, state: state(2) },
  ];
  // Mokly made no branch for an adopted branch.
  return branch.adopted
    ? steps
    : [{ label: words.created(branch.name), state: "done" }, ...steps];
}
