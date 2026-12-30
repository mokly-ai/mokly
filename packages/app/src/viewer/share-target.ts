import type { Build, Project } from "../api/types";
import type { PublicationRef } from "../data/publications";
import { projectPath, referencePath, threadPath } from "../navigation/paths";

import type { ViewerAddress, ViewerEntry } from "./entry";
import { publicationReference } from "./entry-parts";

/** A build's own reference: its pull request, else its branch. */
function buildReference(build: Build): PublicationRef {
  return build.pullRequest
    ? { kind: "pull-request", number: build.pullRequest.number }
    : { kind: "branch", name: build.branch };
}

/** Whether the entry shows a project or a reference, and no record's own page. */
function showsReference(entry: ViewerEntry): boolean {
  return (
    entry.kind === "publication" ||
    entry.kind === "unpublished" ||
    entry.kind === "view-sandbox" ||
    entry.kind === "agent-branch" ||
    (entry.kind === "build" && !entry.route)
  );
}

/**
 * The address that Share copies, without the viewer's keys, as
 * `viewer-address-state.md` gives it: the project for a project address, and
 * else the reference alone, both of which follow what they name as it moves,
 * or the reference at one commit when the address names that commit, a
 * publication or a build. A thread's address on a private project gives
 * itself, and on a public one its branch, because a public reader reads no
 * thread. It never names a publication. Nothing while the
 * address resolves, and nothing for a build address whose build has not
 * published.
 */
export function shareTarget(input: {
  entry: ViewerEntry;
  project: Pick<Project, "workspaceSlug" | "slug" | "visibility">;
  /** The short ID of the thread that the address names. */
  thread?: string;
  /** What the address names. */
  address: Pick<ViewerAddress, "ref" | "commit" | "publicationId">;
  /** The build of a build address, once it is read. */
  build?: Build;
}): string | undefined {
  const { entry, project, address } = input;
  const { ref: addressRef, commit } = address;
  const at = (ref: PublicationRef, sha?: string | null) =>
    referencePath(project.workspaceSlug, project.slug, ref, sha);
  const { thread } = input;
  if (thread !== undefined && project.visibility === "private")
    return showsReference(entry)
      ? threadPath(project.workspaceSlug, project.slug, thread)
      : undefined;
  const named = address.publicationId !== undefined;
  if (!addressRef && !named && showsReference(entry))
    return projectPath(project.workspaceSlug, project.slug);
  switch (entry.kind) {
    case "publication": {
      const ref = addressRef ?? publicationReference(entry.publication);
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
      return ref ? at(ref, commit) : undefined;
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
