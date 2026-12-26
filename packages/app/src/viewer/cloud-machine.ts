import type { AgentAccess } from "./agent-access";
import type { AgentBranchEntry, ViewSandboxEntry, ViewerEntry } from "./entry";
import { setupSteps } from "./setup-steps";
import type { SetupStep } from "./setup-steps";
import type { ViewSandboxStage } from "./view-sandbox";

/** What the cloud machine behind the open reference does now. */
export type CloudState = "running" | "starting" | "paused";

/** The cloud machine behind the open reference, as the bar's status shows it. */
export type CloudMachine =
  | { state: "running"; showing?: "live" | "published" }
  | { state: "starting"; steps: readonly SetupStep[] }
  | { state: "paused"; showing?: "published"; sha?: string };

/**
 * The screens that the stage shows now: the live screens, or a publication
 * with the short SHA of its commit. A stage that still opens its screens, or
 * that could not open them, shows none.
 */
export type ShownScreens =
  { kind: "live" } | { kind: "published"; sha: string | undefined };

/** A machine that runs, with the screens that the stage shows. */
function running(shown: ShownScreens | undefined): CloudMachine {
  return shown === undefined
    ? { state: "running" }
    : { state: "running", showing: shown.kind };
}

/**
 * An agent branch's sandbox. A stage that chose the live screens says that it
 * runs, also over a link that is offline for a moment.
 */
function agentMachine(
  { branch, stage }: AgentBranchEntry,
  repository: string,
  shown: ShownScreens | undefined,
): CloudMachine | undefined {
  const { state, step } = branch.sandbox;
  if (stage.kind === "live") return running(shown);
  switch (state) {
    case "running":
      return running(shown);
    case "starting":
      return { state, steps: setupSteps(repository, step) };
    case "paused":
      if (shown?.kind !== "published") return { state };
      return {
        state,
        showing: "published",
        ...(shown.sha === undefined ? {} : { sha: shown.sha }),
      };
    case "lost":
      return undefined;
  }
}

/**
 * A view sandbox. Opening its reference resumes it, so a paused one starts. A
 * refused or failed start has no machine.
 */
function viewMachine(
  { sandbox }: Pick<ViewSandboxEntry, "sandbox">,
  repository: string,
  shown: ShownScreens | undefined,
): CloudMachine | undefined {
  switch (sandbox.kind) {
    case "live":
      return running(shown);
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
 * A view sandbox behind stored screens: the one that a prop edit starts for
 * the stage's commit, or the one that gets the head ready. It starts or runs
 * while the stage shows the stored screens. A paused sandbox there waits for
 * no resume, and a refused or failed start has no machine.
 */
function behindMachine(
  stage: ViewSandboxStage,
  repository: string,
  shown: ShownScreens | undefined,
): CloudMachine | undefined {
  if (stage.kind === "starting" && stage.sandbox?.sandbox.state === "paused")
    return undefined;
  return viewMachine({ sandbox: stage }, repository, shown);
}

/**
 * The cloud machine behind the open reference: an agent branch's sandbox, a
 * view sandbox that the stage shows, or one behind its stored screens, as
 * `behind` gives it. Stored screens with no such machine have none, and
 * neither has a sandbox that is lost or could not start.
 */
export function cloudMachine(
  entry: ViewerEntry,
  repository: string,
  shown: ShownScreens | undefined,
  behind?: ViewSandboxStage,
): CloudMachine | undefined {
  if (entry.kind === "agent-branch")
    return agentMachine(entry, repository, shown);
  if (entry.kind === "view-sandbox")
    return viewMachine(entry, repository, shown);
  if (entry.kind === "publication" && behind)
    return behindMachine(behind, repository, shown);
  return undefined;
}

/**
 * Whether a message of this reader starts a paused machine again: they can
 * start sessions, nothing refuses their message, also not the last one that
 * they sent, and messages are not paused.
 */
export function canWake({
  access,
  paused,
  refused,
}: {
  access: AgentAccess;
  paused: boolean;
  refused: boolean;
}): boolean {
  return (
    access.kind === "can-start" &&
    !access.signInRequired &&
    !access.spent &&
    !paused &&
    !refused
  );
}
