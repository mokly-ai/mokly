import type { Publication } from "../../api/types";
import type { PublicationRef } from "../../data/publications";

/**
 * The branch whose agent sessions the tab shows: the branch that the address
 * names, or the branch of the publication that it names. A pull request's
 * publication shows none.
 */
export function shownBranch(
  ref: PublicationRef | undefined,
  publication: Publication | undefined,
): string | undefined {
  if (ref) return ref.kind === "branch" ? ref.name : undefined;
  if (!publication || publication.pullRequest !== null) return undefined;
  return publication.branch ?? undefined;
}

/**
 * The branch that the stage shows, which a message's context names: the
 * shown branch, or the branch of a pull request's publication.
 */
export function stageBranch(
  ref: PublicationRef | undefined,
  publication: Publication | undefined,
): string | undefined {
  return shownBranch(ref, publication) ?? publication?.branch ?? undefined;
}
