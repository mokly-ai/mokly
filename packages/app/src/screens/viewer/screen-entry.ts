import type { Project, PullRequest, Session } from "../../api/types";
import { useBranchSandboxes } from "../../data/branch-sandboxes";
import type { PagedItems, PublicationRef } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import { canStartLive } from "../../viewer/live-eligibility";
import { provesAccess } from "../../viewer/member-access";
import { useViewerEntry } from "../../viewer/use-viewer-entry";

/** What the address names: a publication, a reference and its commit, or a build. */
export interface NamedAddress {
  publicationId?: string;
  ref?: PublicationRef;
  commit?: string;
  buildId?: string;
}

/**
 * Resolve the address of the viewer route with what the deployment gives the
 * reader: agent discovery, the view sandbox of a reference with nothing
 * ready, and the live start of stored screens, which a reader who can have a
 * view sandbox of the address's reference gets. `noticed` says whether the
 * project's socket admits the reader.
 */
export function useScreenEntry(input: {
  session: Session | undefined;
  project: Project;
  named: NamedAddress;
  pullRequest: PullRequest | undefined;
  pullRequests: Resource<PagedItems<PullRequest>> | undefined;
}) {
  const { session, project, named } = input;
  const sandboxes = useBranchSandboxes(session !== undefined);
  const noticed = provesAccess(session, project);
  const entry = useViewerEntry(
    {
      ...named,
      projectId: project.id,
      publishingAllowed: project.publishingAllowed,
      viewSandbox: sandboxes.viewSandbox,
    },
    sandboxes.discovery,
    input.pullRequests,
    project.repositoryConnected,
    noticed,
    canStartLive({
      viewSandbox: sandboxes.viewSandbox,
      project,
      reference: named.ref,
      row: input.pullRequest,
    }),
  );
  return { ...entry, sandboxes, noticed };
}
