import type { AgentAccess } from "./agent-access";
import type { AgentBranchEntry, ViewSandboxEntry, ViewerEntry } from "./entry";
import { shortSha } from "./resolution";
import { setupSteps } from "./setup-steps";
import type { SetupStep } from "./setup-steps";

/** What the cloud machine behind the open reference does now. */
export type CloudState = "running" | "starting" | "paused";

/** The cloud machine behind the open reference, as the bar's status shows it. */
export type CloudMachine =
  | { state: "running"; showing?: "live" | "published" }
  | { state: "starting"; steps: readonly SetupStep[] }
  | { state: "paused"; showing?: "published"; sha?: string };

/** The short SHA of the ready publication on the stage, or none without one. */
function publishedSha(stage: AgentBranchEntry["stage"]): string | undefined {
  if (stage.kind !== "publication" || stage.publication.state !== "ready")
    return undefined;
  return shortSha(stage.publication.headSha);
}

/**
 * An agent branch's sandbox. The live screens on the stage say that it runs,
 * also over a link that is offline for a moment.
 */
function agentMachine(
  { branch, stage }: AgentBranchEntry,
  repository: string,
): CloudMachine | undefined {
  const { state, step } = branch.sandbox;
  if (stage.kind === "live") return { state: "running", showing: "live" };
  const sha = publishedSha(stage);
  const published =
    sha === undefined ? {} : ({ showing: "published" } as const);
  switch (state) {
    case "running":
      return { state, ...published };
    case "starting":
      return { state, steps: setupSteps(repository, step) };
    case "paused":
      return { state, ...published, ...(sha === undefined ? {} : { sha }) };
    case "lost":
      return undefined;
  }
}

/**
 * A view sandbox. Opening its reference resumes it, so a paused one starts. A
 * refused or failed start has no machine.
 */
function viewMachine(
  { sandbox }: ViewSandboxEntry,
  repository: string,
): CloudMachine | undefined {
  switch (sandbox.kind) {
    case "live":
      return { state: "running", showing: "live" };
    case "starting":
      return {
        state: "starting",
        steps: setupSteps(repository, sandbox.sandbox?.sandbox.step),
      };
    case "failed":
    case "repository":
    case "minutes":
      return undefined;
  }
}

/**
 * The cloud machine behind the open reference: an agent branch's sandbox or a
 * view sandbox. A reference that shows its publication has none, and neither
 * has a sandbox that is lost or could not start.
 */
export function cloudMachine(
  entry: ViewerEntry,
  repository: string,
): CloudMachine | undefined {
  if (entry.kind === "agent-branch") return agentMachine(entry, repository);
  if (entry.kind === "view-sandbox") return viewMachine(entry, repository);
  return undefined;
}

/**
 * Whether a message of this reader starts a paused machine again: they can
 * start sessions, nothing refuses their message, and messages are not paused.
 */
export function canWake(access: AgentAccess, paused: boolean): boolean {
  return (
    access.kind === "can-start" &&
    !access.signInRequired &&
    !access.spent &&
    !paused
  );
}
