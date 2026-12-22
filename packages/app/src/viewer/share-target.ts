import type { Build, Project } from "../api/types";
import type { PublicationRef } from "../data/publications";
import { projectPath, referencePath } from "../navigation/paths";

import type { ViewerAddress, ViewerEntry } from "./entry";
import { publicationReference } from "./entry-parts";

/** A build's own reference: its pull request, else its branch. */
function buildReference(build: Build): PublicationRef {
  return build.pullRequest
    ? { kind: "pull-request", number: build.pullRequest.number }
    : { kind: "branch", name: build.branch };
}

/**
 * The address that Share copies, without the viewer's keys, as
 * `viewer-address-state.md` gives it: the reference alone, which follows the
 * reference as it moves, or the reference at one commit when the address
 * names that commit, a publication or a build, and the project for a
 * standalone address with no reference. It never names a publication. Nothing
 * while the address resolves, and nothing for a build address whose build has
 * not published.
 */
export function shareTarget(input: {
  entry: ViewerEntry;
  project: Pick<Project, "workspaceSlug" | "slug">;
  /** What the address names. */
  address: Pick<ViewerAddress, "ref" | "commit" | "publicationId">;
  /** The build of a build address, once it is read. */
  build?: Build;
}): string | undefined {
  const { entry, project, address } = input;
  const { ref: addressRef, commit } = address;
  const at = (ref: PublicationRef, sha?: string | null) =>
    referencePath(project.workspaceSlug, project.slug, ref, sha);
  switch (entry.kind) {
    case "publication": {
      const ref = addressRef ?? publicationReference(entry.publication);
      const named = address.publicationId !== undefined;
      return ref
        ? at(ref, named ? entry.publication.headSha : commit)
        : undefined;
    }
    case "view-sandbox":
      return at(entry.reference, entry.commit);
    case "agent-branch":
      return at({ kind: "branch", name: entry.branch.name });
    case "unpublished": {
      const ref = entry.reference ?? addressRef;
      return ref
        ? at(ref, commit)
        : projectPath(project.workspaceSlug, project.slug);
    }
    case "build": {
      if (!entry.route) return addressRef ? at(addressRef, commit) : undefined;
      const { build } = input;
      return build?.state === "published"
        ? at(buildReference(build), build.headSha)
        : undefined;
    }
    default:
      return undefined;
  }
}

/** The address that a build's Open catalogue opens: its reference at its head. */
export function builtCatalogue(
  project: Pick<Project, "workspaceSlug" | "slug">,
  build: Build,
): string {
  return referencePath(
    project.workspaceSlug,
    project.slug,
    buildReference(build),
    build.headSha,
  );
}
