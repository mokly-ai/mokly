import type { Publication } from "../api/types";
import type { PublicationRef } from "../data/publications";

import type {
  EntryReads,
  ReferenceEntry,
  ViewerAddress,
  ViewerEntry,
} from "./entry";
import { referenceStage } from "./reference-stage";
import type { ReferenceRow } from "./reference-stage";
import type { ViewSandboxStage } from "./view-sandbox";

const starting: ViewSandboxStage = { kind: "starting" };

/*
 * The parts of an address's resolution: the stage of a reference with no
 * ready publication, and where a ready publication leads, its reference's
 * address at its head SHA, never a publication address, as
 * `viewer-address-state.md` gives it.
 */

/**
 * The redirect to a ready publication's reference at its head SHA, reading
 * the publication only when the row's newest attempt is not that one.
 */
export async function redirectTo(
  projectId: string,
  ref: PublicationRef,
  row: ReferenceRow,
  publicationId: string,
  reads: EntryReads,
): Promise<ViewerEntry> {
  const newest = row.newestPublication;
  if (newest?.id === publicationId && newest.headSha)
    return { kind: "redirect", ref, commit: newest.headSha };
  const publication = await reads.getPublication(projectId, publicationId);
  // A publication with no head SHA has no commit address; it shows in place.
  return publication.headSha
    ? { kind: "redirect", ref, commit: publication.headSha }
    : { kind: "publication", publication };
}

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
 * The stage of a reference with no ready publication, in the order
 * `referenceStage` gives it: a build, a failed newest publication's details,
 * or a card, which says how a pull request closed or that it comes from a
 * fork when either holds.
 */
export async function withoutReady(
  address: ViewerAddress,
  reference: PublicationRef | undefined,
  row: ReferenceRow | undefined,
  reads: EntryReads,
): Promise<ReferenceEntry> {
  const stage = referenceStage(
    row,
    address.publishingAllowed,
    address.viewSandbox && reference !== undefined,
  );
  if (stage.kind === "view-sandbox") {
    // The stage chooses a view sandbox only for a reference.
    if (!reference) throw new Error("A view sandbox needs its reference.");
    const commit = address.commit ?? null;
    return { kind: "view-sandbox", reference, commit, sandbox: starting };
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
