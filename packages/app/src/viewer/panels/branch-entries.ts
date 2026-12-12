import type { AgentBranch } from "../../data/agent-branches";
import type { RefRow } from "../switcher-row";

/**
 * The entries of the switcher's Branches group, as `viewer-chrome-agent.md`
 * gives them: one entry for each branch name, the branch list's rows and the
 * project's agent branches, in the branch list's order.
 */

/** One entry of the Branches group: a branch of the list, or an agent branch. */
export type BranchEntry =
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
export function branchEntries(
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
