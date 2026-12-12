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

/**
 * The Agent tab carried to the viewer of an agent branch that the reader
 * chose in the branch selector while the tab was current. A new viewer of
 * the project starts on its first tab, so the carry names the Agent tab once
 * there. It lives outside React for the same reason as a start's answer.
 */
let carried: { projectId: string; branch: string } | undefined;

/** Carry the Agent tab to the viewer of `branch`. */
export function carryAgentTab(projectId: string, branch: string): void {
  carried = { projectId, branch };
}

/**
 * Whether the viewer of this branch takes the carried Agent tab. The first
 * viewer of the project that names a branch ends the carry, so a carry that
 * no viewer of its branch took never names the tab later.
 */
export function takeAgentTab(
  projectId: string,
  branch: string | undefined,
): boolean {
  if (branch === undefined || carried?.projectId !== projectId) return false;
  const taken = carried.branch === branch;
  carried = undefined;
  return taken;
}
