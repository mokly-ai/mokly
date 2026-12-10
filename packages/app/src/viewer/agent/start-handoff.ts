import type { AgentBranchCreated } from "../../data/agent-branches";

/**
 * The answer of a start from a draft, handed to the viewer of the new branch.
 * After a start, the app shows the new branch with the Agent tab current, so
 * the address changes and the viewer of that branch takes the answer once:
 * its branch read starts from it, and its tab shows the first session. It
 * lives outside React, because the route of the new branch can mount a new
 * viewer screen.
 */
let held: AgentBranchCreated | undefined;

/** Hold a start's answer for the viewer of its branch. */
export function handOffStart(created: AgentBranchCreated): void {
  held = created;
}

/**
 * The held answer of a start of this branch, which only one taker gets. An
 * answer for another branch stays held.
 */
export function takeStart(
  projectId: string,
  branch: string | undefined,
): AgentBranchCreated | undefined {
  if (
    held === undefined ||
    held.branch.projectId !== projectId ||
    held.branch.name !== branch
  )
    return undefined;
  const taken = held;
  held = undefined;
  return taken;
}
