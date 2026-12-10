import type { AgentBranch } from "../../data/agent-branches";
import type { PublicationRef } from "../../data/publications";
import { branchPath } from "../../navigation/paths";
import { sandboxTones, sandboxWords } from "../agent/pill-state";
import { sandboxState } from "../agent-stage";
import { sameReference } from "../switcher-row";
import type { RefRow } from "../switcher-row";

import type { PanelRow } from "./panel-rows";
import { refRowId, rowFor } from "./ref-rows";
import type { Refs } from "./ref-rows";

/**
 * The agent branches in the switcher's Branches group, as
 * `viewer-chrome-agent.md` gives them: one row for each branch name, in the
 * branch list's order, where an agent branch's row says what its sandbox
 * gives the stage and opens the branch's own address.
 */

/** One row of the Branches group, before it is drawn. */
type BranchEntry =
  { kind: "branch"; row: RefRow } | { kind: "agent"; branch: AgentBranch };

/** One character's code point. */
function codePoint(character: string): number {
  return character.codePointAt(0) ?? 0;
}

/**
 * Compares two names by their UTF-8 bytes, as the branch list orders names.
 * UTF-8 keeps the order of code points, so comparing code points gives the
 * bytewise order without an encoder. A name sorts before every longer name
 * that it starts.
 */
function compareBytewise(left: string, right: string): number {
  const leftPoints = Array.from(left, codePoint);
  const rightPoints = Array.from(right, codePoint);
  const shared = Math.min(leftPoints.length, rightPoints.length);
  for (let index = 0; index < shared; index += 1) {
    const difference = leftPoints[index] - rightPoints[index];
    if (difference !== 0) return difference;
  }
  return leftPoints.length - rightPoints.length;
}

/** The name of an entry's branch. */
function nameOf(entry: BranchEntry): string {
  return entry.kind === "agent" ? entry.branch.name : entry.row.title;
}

/**
 * The Branches group's entries: the branch list in its order, where an agent
 * branch takes the place of the branch of its name, and each other agent
 * branch, such as one that is not on GitHub yet, stands among the names in
 * bytewise order. The list gives the default branch first, so the first entry
 * keeps its place.
 */
function branchEntries(
  rows: readonly RefRow[],
  agents: readonly AgentBranch[],
): BranchEntry[] {
  const byName = new Map(agents.map((branch) => [branch.name, branch]));
  const listed = new Set(rows.map((row) => row.title));
  const [first, ...rest] = rows.map((row): BranchEntry => {
    const branch = byName.get(row.title);
    return branch ? { kind: "agent", branch } : { kind: "branch", row };
  });
  const unlisted = [...byName.values()]
    .filter((branch) => !listed.has(branch.name))
    .map((branch): BranchEntry => ({ kind: "agent", branch }))
    .sort((left, right) => compareBytewise(nameOf(left), nameOf(right)));
  const entries: BranchEntry[] = first ? [first] : [];
  let next = 0;
  for (const entry of rest) {
    while (
      next < unlisted.length &&
      compareBytewise(nameOf(unlisted[next]), nameOf(entry)) < 0
    ) {
      entries.push(unlisted[next]);
      next += 1;
    }
    entries.push(entry);
  }
  return [...entries, ...unlisted.slice(next)];
}

/**
 * An agent branch's row: its name in mono, what the pill says of its sandbox
 * with the pill's tone, and no short SHA, because the list gives no
 * publication of the stage. It opens the branch's own address, as a branch's
 * row does, unless the reader is on it.
 */
function agentRowFor(
  branch: AgentBranch,
  workspaceSlug: string,
  projectSlug: string,
  current: PublicationRef | undefined,
): PanelRow {
  const ref = { kind: "branch", name: branch.name } as const;
  const state = sandboxState(branch.sandbox);
  const shown: PanelRow = {
    id: refRowId(ref),
    title: branch.name,
    form: "reference",
    detail: sandboxWords[state],
    status: sandboxTones[state],
  };
  return sameReference(ref, current)
    ? { ...shown, current: true, mark: "Current" }
    : { ...shown, href: branchPath(workspaceSlug, projectSlug, branch.name) };
}

/** The rows of the switcher's Branches group, agent branches among them. */
export function branchRows(
  refs: Pick<Refs, "branches" | "agentBranches">,
  workspaceSlug: string,
  projectSlug: string,
  current: PublicationRef | undefined,
): PanelRow[] {
  return branchEntries(refs.branches, refs.agentBranches).map((entry) =>
    entry.kind === "agent"
      ? agentRowFor(entry.branch, workspaceSlug, projectSlug, current)
      : rowFor(entry.row, workspaceSlug, projectSlug, current),
  );
}
