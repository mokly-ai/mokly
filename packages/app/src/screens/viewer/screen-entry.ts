import type { Project, PullRequest, Session } from "../../api/types";
import { useBranchSandboxes } from "../../data/branch-sandboxes";
import type { PagedItems, PublicationRef } from "../../data/publications";
import type { Resource } from "../../data/use-resource";
import { readerCanStartLive } from "../../viewer/live-eligibility";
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
 * view sandbox of the resolved reference gets. `noticed` says whether the
 * project's socket admits the reader, and `ofProject` whether the address
 * names the project alone, so that the project chooses the branch.
 */
export function useScreenEntry(input: {
  session: Session | undefined;
  project: Project;
  named: NamedAddress;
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
    readerCanStartLive(sandboxes.viewSandbox, project),
  );
  const { publicationId, ref, commit, buildId } = named;
  const ofProject = (publicationId ?? ref ?? commit ?? buildId) === undefined;
  return { ...entry, sandboxes, noticed, ofProject };
}
