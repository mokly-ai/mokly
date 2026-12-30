import { asApiError } from "../api/errors";
import type { Branch, Publication } from "../api/types";
import { findRow, hasCatalogue, readReferenceRow } from "../data/publications";
import type { PublicationRef } from "../data/publications";

import type {
  EntryReads,
  ReferenceEntry,
  RoutePullRequests,
  ViewerAddress,
  ViewerEntry,
} from "./entry";
import { referenceStage } from "./reference-stage";
import type { ReferenceRow } from "./reference-stage";
import type { ViewSandboxStage } from "./view-sandbox";

const starting: ViewSandboxStage = { kind: "starting" };

/*
 * The parts of an address's resolution, as `viewer-address-state.md` gives
 * it: the reference a publication belongs to, the answer for a publication that
 * the reader cannot open, and the stage of a reference with no ready
 * publication.
 */

/** The reference a publication belongs to: its pull request, else its branch. */
export function publicationReference(
  publication: Publication,
): PublicationRef | undefined {
  if (publication.pullRequest)
    return { kind: "pull-request", number: publication.pullRequest.number };
  return publication.branch
    ? { kind: "branch", name: publication.branch }
    : undefined;
}

/**
 * A publication the reader cannot open is the same answer as one that never
 * existed, so the address ends at the command palette rather than disclosing which.
 */
export function missingOrError(caught: unknown): ViewerEntry {
  const error = asApiError(caught);
  if (
    error &&
    (error.reason === "not-found" || error.reason === "permission-denied")
  ) {
    return { kind: "missing" };
  }
  return error ? { kind: "error", error } : { kind: "missing" };
}

/**
 * The reference that the viewer shows: the one that the address names, or the
 * branch that a project address resolved to. The address of a publication or
 * a build names none, and its own record says which reference it belongs to.
 */
export function shownRef(
  named: PublicationRef | undefined,
  entry: ViewerEntry,
): PublicationRef | undefined {
  if (named) return named;
  switch (entry.kind) {
    case "publication":
    case "build":
    case "unpublished":
    case "view-sandbox":
      return entry.reference;
    case "agent-branch":
      return { kind: "branch", name: entry.branch.name };
    default:
      return undefined;
  }
}

/**
 * The reference whose own address this is, given the reference that the stage
 * shows: a standalone address stands for the shown reference, and the address
 * of one commit, publication or build is no reference's own.
 */
export function ownReference(
  address: Pick<ViewerAddress, "ref" | "commit" | "publicationId" | "buildId">,
  shown: PublicationRef | undefined,
): PublicationRef | undefined {
  const { commit, publicationId, buildId } = address;
  if (commit ?? publicationId ?? buildId) return undefined;
  return address.ref ?? shown;
}

/**
 * The stage of a reference with no ready publication, in the order
 * `referenceStage` gives it: a build, a failed newest publication's details,
 * or a card, which says how a pull request closed or that it comes from a
 * fork when either holds. While no configuration answer decides the view
 * sandbox, the stage goes without one and carries it, so a late answer needs
 * no second read.
 */
export async function withoutReady(
  address: ViewerAddress,
  reference: PublicationRef | undefined,
  row: ReferenceRow | undefined,
  reads: EntryReads,
): Promise<ReferenceEntry> {
  const { viewSandbox } = address;
  const stage = referenceStage(
    row,
    address.publishingAllowed,
    viewSandbox !== false && reference !== undefined,
  );
  if (stage.kind === "view-sandbox") {
    // The stage chooses a view sandbox only for a reference.
    if (!reference) throw new Error("A view sandbox needs its reference.");
    const live = {
      kind: "view-sandbox",
      reference,
      commit: address.commit ?? row?.headSha ?? null,
      sandbox: starting,
    } as const;
    if (viewSandbox) return live;
    const decided = { ...address, viewSandbox: false };
    const shown = await withoutReady(decided, reference, row, reads);
    return shown.kind === "view-sandbox"
      ? shown
      : { ...shown, viewSandbox: live };
  }
  // A build and a failed publication name no commit, so an address at one
  // commit skips them.
  if (address.commit !== undefined && stage.kind !== "card") {
    return { kind: "unpublished", reference, closed: undefined, fork: false };
  }
  if (stage.kind === "build") {
    return { kind: "build", buildId: stage.buildId, route: false };
  }
  if (stage.kind === "failed-publication") {
    const publication = await reads.getPublication(
      address.projectId,
      stage.publicationId,
    );
    return { kind: "publication", publication };
  }
  return {
    kind: "unpublished",
    reference,
    closed: stage.closed,
    fork: stage.fork,
  };
}

/**
 * The row one reference alias names, from the list that carries its state. A
 * pull request's row comes from the list the route already read, even when
 * that list holds no row for it; the entry lists pull requests itself only
 * when the route has not read them. The route reads no branch list.
 */
export async function referenceRow(
  projectId: string,
  ref: PublicationRef,
  reads: EntryReads,
  routePulls: RoutePullRequests,
): Promise<ReferenceRow | undefined> {
  if (ref.kind === "pull-request") {
    const pulls = await routePulls();
    if (pulls !== undefined) {
      return pulls.items.find((pull) => pull.number === ref.number);
    }
  }
  return readReferenceRow(projectId, ref, reads);
}

/** The reads that choose the branch of a project address. */
export type ProjectReads = Pick<EntryReads, "everyBranch" | "listPublications">;

/**
 * The branch that a project address shows: its default branch, which the list
 * gives first, or the branch with the newest ready publication while the
 * default branch has none. With nothing ready anywhere it is the default
 * branch. The first read, the poll and View latest all choose through it.
 */
export async function projectBranch(
  projectId: string,
  reads: ProjectReads,
): Promise<{ row: Branch; publication?: Publication } | undefined> {
  const { items } = await reads.everyBranch(projectId);
  const [preferred, ...others] = items;
  if (preferred === undefined) return undefined;
  const fallback =
    preferred.latestPublicationId === null
      ? await projectFallback(projectId, others, reads)
      : undefined;
  return fallback ?? { row: preferred };
}

/** The first ready target in publication admission order, if a branch has one. */
async function projectFallback(
  projectId: string,
  branches: readonly Branch[],
  reads: ProjectReads,
): Promise<{ row: Branch; publication: Publication } | undefined> {
  const targets = new Map<string, Branch>();
  for (const row of branches) {
    const id = row.latestPublicationId;
    if (id !== null && !targets.has(id)) targets.set(id, row);
  }
  if (!targets.size) return undefined;
  const publication = await findRow(
    (cursor) => reads.listPublications(projectId, cursor),
    (row) => targets.has(row.id) && hasCatalogue(row),
    Infinity,
  );
  if (!publication) return undefined;
  const row = targets.get(publication.id);
  return row && { row, publication };
}

/** Read the catalogue of a branch's ready target, not its upload history. */
export async function branchTarget(
  projectId: string,
  row: ReferenceRow | undefined,
  reads: EntryReads,
): Promise<Publication | undefined> {
  const id = row?.latestPublicationId;
  if (!id) return undefined;
  const publication = await reads.getPublication(projectId, id);
  return hasCatalogue(publication) ? publication : undefined;
}
