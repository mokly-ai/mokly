import type { Build, Project } from "../api/types";
import type { PublicationRef } from "../data/publications";
import { projectPath, referencePath } from "../navigation/paths";

import type { ViewerEntry } from "./entry";
import { publicationReference } from "./entry-parts";

/** A build's own reference: its pull request, else its branch. */
function buildReference(build: Build): PublicationRef {
  return build.pullRequest
    ? { kind: "pull-request", number: build.pullRequest.number }
    : { kind: "branch", name: build.branch };
}

/**
 * The address that Share copies, without the viewer's keys, as
 * `viewer-address-state.md` gives it: the reference at the commit that the
 * stage shows, the reference alone for a view sandbox that follows the head,
 * and the project for a standalone address with no reference. It never names
 * a publication. Nothing while the address resolves, and nothing for a build
 * address whose build has not published.
 */
export function shareTarget(input: {
  entry: ViewerEntry;
  project: Pick<Project, "workspaceSlug" | "slug">;
  /** The reference that the address names. */
  addressRef?: PublicationRef;
  /** The commit that the address names. */
  commit?: string;
  /** The build of a build address, once it is read. */
  build?: Build;
}): string | undefined {
  const { entry, project, addressRef, commit } = input;
  const at = (ref: PublicationRef, sha?: string | null) =>
    referencePath(project.workspaceSlug, project.slug, ref, sha);
  switch (entry.kind) {
    case "publication": {
      const ref = addressRef ?? publicationReference(entry.publication);
      return ref ? at(ref, entry.publication.headSha) : undefined;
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
