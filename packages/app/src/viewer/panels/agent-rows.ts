import type { AgentBranch } from "../../data/agent-branches";
import type { PublicationRef } from "../../data/publications";
import { branchPath } from "../../navigation/paths";
import { sandboxTones, sandboxWords } from "../agent/pill-state";
import { sandboxState } from "../agent-stage";
import { sameReference } from "../switcher-row";

import type { BranchEntry } from "./branch-entries";
import type { PanelRow } from "./panel-rows";
import { followed, refRowId, rowFor } from "./ref-rows";

/**
 * The rows of the switcher's Branches group, as `viewer-chrome-agent.md`
 * gives them: an agent branch's row says what its sandbox gives the stage
 * and opens the branch's own address, and every other row is a branch's row.
 */

/** Where the Branches group's rows lead from, and what the reader is on. */
export interface BranchRowPlace {
  workspaceSlug: string;
  projectSlug: string;
  /** The reference that the reader is on, whose branch row says Current. */
  current: PublicationRef | undefined;
  /**
   * The reference that the address names. An agent branch's row says Current
   * only at the branch's own address, because a saved publication or a build
   * of the branch is not where its live screens show.
   */
  address: PublicationRef | undefined;
  /** How a row that leads somewhere is followed: the switcher's own move. */
  follow: (href: string) => void;
  /** Called as the reader follows an agent branch's row, with its name. */
  onFollowAgent?: (branch: string) => void;
}

/**
 * An agent branch's row: its name in mono, what the pill says of its sandbox
 * with the pill's tone, and no short SHA, because the list gives no
 * publication of the stage. It opens the branch's own address, unless the
 * reader is there.
 */
function agentRowFor(branch: AgentBranch, place: BranchRowPlace): PanelRow {
  const ref = { kind: "branch", name: branch.name } as const;
  const state = sandboxState(branch.sandbox);
  const shown: PanelRow = {
    id: refRowId(ref),
    title: branch.name,
    form: "reference",
    detail: sandboxWords[state],
    status: sandboxTones[state],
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
  const { workspaceSlug, projectSlug, current, follow } = place;
  return entries.map((entry) =>
    entry.kind === "agent"
      ? agentRowFor(entry.branch, place)
      : followed(
          rowFor(entry.row, workspaceSlug, projectSlug, current),
          follow,
        ),
  );
}
