import { everyBranch, everyPullRequest } from "../../data/publications";
import type { PublicationRef } from "../../data/publications";
import type { ReferenceRowState } from "../build-state";
import { publicationTones, publishedDay, shortSha } from "../resolution";
import { rowTarget, sameReference } from "../switcher-row";
import type { RefRow } from "../switcher-row";

import type { PanelRow } from "./panel-rows";

/** Everything the switcher shows, read so that no row states another's facts. */
interface Refs {
  branches: readonly RefRow[];
  pullRequests: readonly RefRow[];
  /** Whether the read stopped at its cap with references still unread. */
  truncated: boolean;
}

/**
 * Every reference of the project, each carrying its own newest attempt.
 *
 * No request per reference: the state, time and head a row shows come from the
 * row itself, so nothing here asks a reference for its history. What scales is
 * pages rather than references — one read per page of each list, bounded by
 * `referencePageLimit`. Both lists are followed to their last page, because a
 * switcher that showed only the first fifty branches would leave a reader
 * unable to reach the rest and say nothing about it.
 */
export async function readRefs(projectId: string): Promise<Refs> {
  const [branches, pullRequests] = await Promise.all([
    everyBranch(projectId),
    everyPullRequest(projectId),
  ]);
  return {
    branches: branches.items.map((branch) => ({
      ref: { kind: "branch", name: branch.name },
      title: branch.name,
      ready: branch.latestPublicationId,
      newest: branch.newestPublication,
      newestBuild: branch.newestBuild,
    })),
    pullRequests: pullRequests.items.map((pull) => ({
      ref: { kind: "pull-request", number: pull.number },
      title: "#" + pull.number + " " + pull.title,
      author: pull.author ?? undefined,
      ready: pull.latestPublicationId,
      newest: pull.newestPublication,
      newestBuild: pull.newestBuild,
    })),
    truncated: branches.truncated || pullRequests.truncated,
  };
}

/**
 * The id of a reference's row, which is also the DOM id that the search names
 * while the row is active: the kind and a branch's name or a pull request's
 * number. A Git branch name and a number hold no whitespace, but a branch
 * label that an upload names can. The reader's own reference gives its row's
 * id before the rows are read.
 */
export function refRowId(ref: PublicationRef): string {
  return ref.kind === "branch"
    ? "branch:" + ref.name
    : "pull-request:" + ref.number;
}

/** What one reference's newest attempt says about itself. */
function detailFor(row: ReferenceRowState): string {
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
 * already are, so its row takes the signal-soft fill and says Current; every
 * other row leads where `rowTarget` says.
 */
export function rowFor(
  row: RefRow,
  workspaceSlug: string,
  projectSlug: string,
  current: PublicationRef | undefined,
): PanelRow {
  const { state, href } = rowTarget(row, workspaceSlug, projectSlug);
  const detail = detailFor(state);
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

/** The rows whose title holds the search, ignoring case and outer spaces. */
export function matching(
  rows: readonly PanelRow[],
  search: string,
): PanelRow[] {
  const needle = search.trim().toLowerCase();
  if (needle.length === 0) return [...rows];
  return rows.filter((row) => row.title.toLowerCase().includes(needle));
}
