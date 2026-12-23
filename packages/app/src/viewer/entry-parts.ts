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
 * The parts of an address's resolution, as `viewer-address-state.md` gives
 * it: the reference a publication belongs to, and the stage of a reference
 * with no ready publication.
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
