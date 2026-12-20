import { everyAgentBranch } from "../../data/agent-branches";
import type { AgentBranch } from "../../data/agent-branches";
import type { AgentDiscovery } from "../../data/agent-discovery";
import { everyBranch, everyPullRequest } from "../../data/publications";
import type { PagedItems, PublicationRef } from "../../data/publications";
import type { ReferenceRowState } from "../build-state";
import { publicationTones, publishedDay, shortSha } from "../resolution";
import { rowTarget, sameReference } from "../switcher-row";
import type { RefRow } from "../switcher-row";

import { branchEntries } from "./branch-entries";
import type { BranchEntry } from "./branch-entries";
import type { PanelRow } from "./panel-rows";

/** Everything the switcher shows, read so that no row states another's facts. */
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
 * switcher that showed only the first fifty branches would leave a reader
 * unable to reach the rest and say nothing about it, and a list that stopped
 * at the cap makes the whole read capped. The agent branches are read only
 * with `discovery`, the leave of a deployment that runs branch sandboxes, so
 * elsewhere the switcher makes only the reads of a project without them. A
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
    ready: branch.latestPublicationId,
    newest: branch.newestPublication,
    newestBuild: branch.newestBuild,
    committedAt: branch.committedAt,
  }));
  return {
    branches: branchEntries(branchRows, agentBranches.items),
    pullRequests: pullRequests.items.map((pull) => ({
      ref: { kind: "pull-request", number: pull.number },
      title: "#" + pull.number + " " + pull.title,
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
 * What one reference's newest attempt says about itself. A ready branch names
 * the day of its head commit, and the day it published when the provider gave
 * no commit date.
 */
function detailFor(
  row: ReferenceRowState,
  committedAt?: string | null,
): string {
  if (row.state === "ready" && committedAt) {
    return "Committed " + publishedDay(committedAt);
  }
  if (row.state === "ready" && row.publishedAt) {
    return "Published " + publishedDay(row.publishedAt);
  }
  if (row.state === "publishing") return "Publishing now";
  if (row.state === "failed") return "Unable to publish";
  return "No publication yet";
}

/**
 * One reference's row. Its state comes from the newer of its newest
 * publication and newest build, and its short SHA from whichever that was.
 * A branch reads in mono, as a reference does, and a pull request keeps its
 * number and title in sans. The reference the reader is on is where they
 * already are, so its row takes the neutral fill and says Current; every
 * other row leads where `rowTarget` says.
 */
export function rowFor(
  row: RefRow,
  workspaceSlug: string,
  projectSlug: string,
  current: PublicationRef | undefined,
): PanelRow {
  const { state, href } = rowTarget(row, workspaceSlug, projectSlug);
  const detail = detailFor(state, row.committedAt);
  const shown: PanelRow = {
    id: refRowId(row.ref),
    title: row.title,
    form: row.ref.kind === "branch" ? "reference" : "pullRequest",
    detail: row.author ? row.author + " · " + detail : detail,
    status: publicationTones[state.state],
    sha: shortSha(state.headSha),
  };
  return sameReference(row.ref, current)
    ? { ...shown, current: true, mark: "Current" }
    : { ...shown, href };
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
