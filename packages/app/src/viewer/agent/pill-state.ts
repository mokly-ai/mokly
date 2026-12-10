import type { AgentBranch } from "../../data/agent-branches";
import type { AgentFollowState } from "../../data/agent-follow-state";

/**
 * What an agent branch's sandbox gives the stage, which the publication pill
 * says in place of a publication's state: its live screens, its start, or
 * nothing while it is paused or lost.
 */
export type SandboxState = "live" | "starting" | "paused";

/** The status tone of each sandbox state, in the pill's dot. */
export const sandboxTones = {
  live: "success",
  starting: "neutral",
  paused: "neutral",
} as const satisfies Record<SandboxState, "neutral" | "success">;

/** What the pill says of each sandbox state. */
export const sandboxWords = {
  live: "Live",
  starting: "Starting",
  paused: "Paused",
} as const satisfies Record<SandboxState, string>;

/**
 * What the pill says of an agent branch's sandbox, as
 * `viewer-chrome-live-stage.md` gives it: Starting while it starts, Live while
 * it runs with an online link whose serve is ready, and Paused while it is
 * paused or lost. While the link of a running sandbox is offline, or not there
 * yet, or its serve is not ready, the pill says Starting, because the live
 * screens come with a ready serve on the link.
 */
export function sandboxState(sandbox: AgentBranch["sandbox"]): SandboxState {
  switch (sandbox.state) {
    case "starting":
      return "starting";
    case "running":
      return sandbox.link?.online === true && sandbox.link.serve === "ready"
        ? "live"
        : "starting";
    case "paused":
    case "lost":
      return "paused";
  }
}

/**
 * What the pill says of the shown branch: its sandbox's state once the
 * followed read finds an agent branch of that name, and nothing while the
 * read runs, fails or finds none, so the pill keeps the publication's state.
 */
export function agentPillState(
  follow: AgentFollowState | undefined,
): SandboxState | undefined {
  const branch = follow?.branch;
  if (branch?.status !== "ready" || branch.value === null) return undefined;
  return sandboxState(branch.value.sandbox);
}
