import type { Branch } from "../api/types";
import {
  followKeyedPages,
  getPublication,
  listBranches,
  listPublications,
  readReferenceRow,
  readyPublicationAt,
} from "../data/publications";
import type { PagedItems, PublicationRef } from "../data/publications";

import { projectBranch } from "./entry-parts";
import type { ProjectReads } from "./entry-parts";
import type { ReferenceRow } from "./reference-stage";

/**
 * The commit to prepare, or a ready commit and whether its alias shows it.
 * `branch` is the branch that a project address shows now, when the poll
 * chose it.
 */
export type NewestCommit = { branch?: string } & (
  | { sha: string; readiness: "ready"; atAlias: boolean }
  | { sha: string; readiness: "prepare" }
);

/** The reads of the newest commit, which a test replaces. */
export interface LatestReads {
  readReferenceRow: (
    projectId: string,
    ref: PublicationRef,
  ) => Promise<ReferenceRow | undefined>;
  readyPublicationAt: typeof readyPublicationAt;
  getPublication: typeof getPublication;
}

export const latestReads: LatestReads = {
  readReferenceRow: (projectId, ref) => readReferenceRow(projectId, ref),
  readyPublicationAt,
  getPublication,
};

/**
 * The branches that choose what a project address shows: the first page alone
 * while the default branch, which it lists first, has a ready publication,
 * and otherwise every branch. The poll reads them each minute.
 */
async function choosingBranches(
  projectId: string,
): Promise<PagedItems<Branch>> {
  const first = await listBranches(projectId);
  return followKeyedPages(
    async (cursor) =>
      cursor === undefined ? first : listBranches(projectId, cursor),
    (branch) => branch.name,
    first.items[0]?.latestPublicationId ? 1 : undefined,
  );
}

const projectReads: ProjectReads = {
  everyBranch: choosingBranches,
  listPublications,
};

/** The commit of the ready target of a reference, which its alias shows. */
async function readyTargetCommit(
  projectId: string,
  row: ReferenceRow,
  reads: LatestReads,
): Promise<string | null> {
  const id = row.latestPublicationId;
  if (id === null) return null;
  const newest = row.newestPublication;
  if (newest?.id === id && newest.headSha !== null) return newest.headSha;
  return (await reads.getPublication(projectId, id)).headSha;
}

/**
 * Read the newest commit of `ref`, when it is not `shown`. The newest commit
 * is the observed head, `headSha` of the reference's row, and the commit of
 * its ready target while no head is observed.
 */
export async function readNewestCommit(
  projectId: string,
  ref: PublicationRef,
  shown: string,
  reads: LatestReads = latestReads,
): Promise<NewestCommit | undefined> {
  const row = await reads.readReferenceRow(projectId, ref);
  return row && newestOfRow(projectId, row, shown, reads);
}

/** The newest commit of the reference of `row`, when it is not `shown`. */
async function newestOfRow(
  projectId: string,
  row: ReferenceRow,
  shown: string,
  reads: LatestReads,
): Promise<NewestCommit | undefined> {
  if (row.headSha === null) {
    const sha = await readyTargetCommit(projectId, row, reads);
    return sha === null || sha === shown
      ? undefined
      : { sha, readiness: "ready", atAlias: true };
  }
  const sha = row.headSha;
  if (sha === shown) return undefined;
  const publication = await reads.readyPublicationAt(projectId, sha);
  if (publication === undefined) return { sha, readiness: "prepare" };
  const aliasCommit =
    publication.id === row.latestPublicationId
      ? sha
      : await readyTargetCommit(projectId, row, reads).catch(() => null);
  return { sha, readiness: "ready", atAlias: aliasCommit === sha };
}

/**
 * Read the newest commit that a project address shows now, when the stage does
 * not show it. The address chooses its branch again, as its first read did.
 * While it chooses another branch than `branch`, the one on the stage, the
 * commit of that branch's ready target comes first, also when it is `shown`,
 * because the address shows that branch. With no `shown`, an agent branch is
 * on the stage and offers its own commits, so only another branch counts.
 */
export async function readProjectCommit(
  projectId: string,
  branch: string,
  shown: string | undefined,
  reads: LatestReads,
): Promise<NewestCommit | undefined> {
  const chosen = await projectBranch(projectId, projectReads);
  if (chosen === undefined) return undefined;
  const { row, publication } = chosen;
  if (row.name !== branch) {
    const sha = publication
      ? publication.headSha
      : await readyTargetCommit(projectId, row, reads);
    if (sha !== null)
      return { sha, readiness: "ready", atAlias: true, branch: row.name };
  }
  if (shown === undefined) return undefined;
  const newest = await newestOfRow(projectId, row, shown, reads);
  return newest && { ...newest, branch: row.name };
}
