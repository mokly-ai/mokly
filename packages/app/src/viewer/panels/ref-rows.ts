import { everyAgentBranch } from "../../data/agent-branches";
import type { AgentBranch } from "../../data/agent-branches";
import type { AgentDiscovery } from "../../data/agent-discovery";
import { everyBranch, everyPullRequest } from "../../data/publications";
import type { PagedItems, PublicationRef } from "../../data/publications";
import { referenceRowState } from "../build-state";
import { rowTarget, sameReference } from "../ref-row";
import type { RefRow } from "../ref-row";
import { shortSha } from "../resolution";

import { branchEntries } from "./branch-entries";
import type { BranchEntry } from "./branch-entries";
import type { PanelRow } from "./panel-rows";

/** Everything the command palette shows, read so that no row states another's facts. */
export interface Refs {
  /** The Branches group: the branch list, with the agent branches among it. */
  branches: readonly BranchEntry[];
  pullRequests: readonly RefRow[];
  /** Whether the read stopped at its cap with references still unread. */
  truncated: boolean;
}

/** No agent branch, which a read of them that fails gives. */
const noAgentBranches: PagedItems<AgentBranch> = {
  items: [],
  truncated: false,
};

/**
 * Every reference of the project, each carrying its own newest attempt, with
 * the project's agent branches and their sandboxes among the branches.
 *
 * No request per reference: the state, time and head a row shows come from the
 * row itself, so nothing here asks a reference for its history. What scales is
 * pages rather than references — one read per page of each list, bounded by
 * `referencePageLimit`. Each list is followed to its last page, because a
 * palette that showed only the first fifty branches would leave a reader
 * unable to reach the rest and say nothing about it, and a list that stopped
 * at the cap makes the whole read capped. The agent branches are read only
 * with `discovery`, the leave of a deployment that runs branch sandboxes, so
 * elsewhere the command palette makes only the reads of a project without them. A
 * read of the agent branches that fails, such as for a reader without member
 * access, lists none, so the other rows show as they do on a project without
 * them.
 */
export async function readRefs(
  projectId: string,
  discovery: AgentDiscovery | undefined,
): Promise<Refs> {
  const lists = await Promise.all([
    everyBranch(projectId),
    everyPullRequest(projectId),
    discovery
      ? everyAgentBranch(discovery, projectId).catch(() => noAgentBranches)
      : noAgentBranches,
  ]);
  const [branches, pullRequests, agentBranches] = lists;
  const branchRows = branches.items.map((branch): RefRow => ({
    ref: { kind: "branch", name: branch.name },
    title: branch.name,
    branch: branch.name,
    ready: branch.latestPublicationId,
    newest: branch.newestPublication,
    newestBuild: branch.newestBuild,
  }));
  return {
    branches: branchEntries(branchRows, agentBranches.items),
    pullRequests: pullRequests.items.map((pull) => ({
      ref: { kind: "pull-request", number: pull.number },
      title: "#" + pull.number + " " + pull.title,
      branch: pull.fork ? undefined : pull.branch,
      author: pull.author ?? undefined,
      ready: pull.latestPublicationId,
      newest: pull.newestPublication,
      newestBuild: pull.newestBuild,
    })),
    truncated: lists.some((list) => list.truncated),
  };
}

/**
 * The key of a reference's row: the kind and a branch's name or a pull
 * request's number. A branch label that an upload names can hold whitespace,
 * so the row's HTML id comes from `rowElementId`, not from the key alone. The
 * reader's own reference gives its row's key before the rows are read.
 */
export function refRowId(ref: PublicationRef): string {
  return ref.kind === "branch"
    ? "branch:" + ref.name
    : "pull-request:" + ref.number;
}

/**
 * One reference's row. It names no state and has no status dot: its line
 * holds a pull request's author and the short SHA of the newer of its newest
 * publication and newest build, or either alone. A branch reads in mono, as a
 * reference does, and a pull request keeps its number and title in sans. At
 * the reference's own address, `address`, the reader is already there, so its
 * row takes the neutral fill and says Current; every other row opens its
 * reference's address, also from one commit of that reference.
 */
export function rowFor(
  row: RefRow,
  workspaceSlug: string,
  projectSlug: string,
  address: PublicationRef | undefined,
): PanelRow {
  const sha = shortSha(referenceRowState(row.newest, row.newestBuild).headSha);
  const line = [row.author, sha].filter((part) => part !== undefined);
  const shown: PanelRow = {
    id: refRowId(row.ref),
    title: row.title,
    form: row.ref.kind === "branch" ? "reference" : "pullRequest",
    ...(line.length === 0 ? {} : { detail: line.join(" · ") }),
  };
  return sameReference(row.ref, address)
    ? { ...shown, current: true, mark: "Current" }
    : { ...shown, href: rowTarget(row, workspaceSlug, projectSlug) };
}

/** A row that leads somewhere, with the press that follows it. */
export function followed(
  shown: PanelRow,
  follow: (href: string) => void,
  before?: () => void,
): PanelRow {
  const href = shown.href;
  if (href === undefined) return shown;
  return {
    ...shown,
    onFollow: () => {
      before?.();
      follow(href);
    },
  };
}

/** The rows whose title holds the search, ignoring case and outer spaces. */
export function matching(
  rows: readonly PanelRow[],
  search: string,
): PanelRow[] {
  const needle = search.trim().toLowerCase();
  if (needle.length === 0) return [...rows];
  return rows.filter((row) => row.title.toLowerCase().includes(needle));
}
