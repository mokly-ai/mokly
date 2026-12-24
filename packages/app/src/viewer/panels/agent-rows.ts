import type { AgentBranch } from "../../data/agent-branches";
import type { PublicationRef } from "../../data/publications";
import { branchPath } from "../../navigation/paths";
import { sameReference } from "../switcher-row";

import type { BranchEntry } from "./branch-entries";
import type { PanelRow } from "./panel-rows";
import { followed, refRowId, rowFor } from "./ref-rows";

/**
 * The rows of the switcher's Branches group, as `viewer-chrome-agent.md`
 * gives them: an agent branch's row has no line and opens the branch's own
 * address, and every other row is a branch's row.
 */

/** Where the Branches group's rows lead from, and what the reader is on. */
export interface BranchRowPlace {
  workspaceSlug: string;
  projectSlug: string;
  /**
   * The reference that the address names without a commit, whose row says
   * Current: at one commit or a build of a branch, the row leads back to it.
   */
  address: PublicationRef | undefined;
  /** How a row that leads somewhere is followed: the switcher's own move. */
  follow: (href: string) => void;
  /** Called as the reader follows an agent branch's row, with its name. */
  onFollowAgent?: (branch: string) => void;
}

/**
 * An agent branch's row: its name in mono, with no status dot and no line,
 * because the list gives no publication of the stage. It opens the branch's
 * own address, unless the reader is there.
 */
function agentRowFor(branch: AgentBranch, place: BranchRowPlace): PanelRow {
  const ref = { kind: "branch", name: branch.name } as const;
  const shown: PanelRow = {
    id: refRowId(ref),
    title: branch.name,
    form: "reference",
  };
  if (sameReference(ref, place.address))
    return { ...shown, current: true, mark: "Current" };
  const href = branchPath(place.workspaceSlug, place.projectSlug, branch.name);
  return followed({ ...shown, href }, place.follow, () =>
    place.onFollowAgent?.(branch.name),
  );
}

/**
 * The rows of the switcher's Branches group, agent branches among them, each
 * row that leads somewhere with the press that follows it.
 */
export function branchRows(
  entries: readonly BranchEntry[],
  place: BranchRowPlace,
): PanelRow[] {
  const { workspaceSlug, projectSlug, address, follow } = place;
  return entries.map((entry) =>
    entry.kind === "agent"
      ? agentRowFor(entry.branch, place)
      : followed(
          rowFor(entry.row, workspaceSlug, projectSlug, address),
          follow,
        ),
  );
}
