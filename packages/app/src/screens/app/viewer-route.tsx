import { useRouter } from "expo-router";
import { useEffect } from "react";

import { ApiError } from "../../api/errors";
import type { Project, PullRequest, Session, Workspace } from "../../api/types";
import type { PublicationRef } from "../../data/publications";
import { everyPullRequest } from "../../data/publications";
import {
  workspaceResourceScope,
  projectResourceScope,
} from "../../data/resource-invalidation";
import type { Thread } from "../../data/threads";
import { useResource } from "../../data/use-resource";
import type { Resource } from "../../data/use-resource";
import { getWorkspace } from "../../data/workspaces";
import {
  replaceAddress,
  useAddressPathname,
  useAddressSearch,
} from "../../navigation/address";
import { writeLastProject } from "../../navigation/last-opened";
import { removeQueryKeys } from "../../navigation/query";
import { ViewerFrameWait } from "../viewer/frame-wait";
import { ViewerScreen } from "../viewer/viewer-screen";

import { ProjectPermalinkRoute } from "./permalink-route";
import { PublicProjectRoute } from "./project-route";
import type { ProjectRead } from "./project-route";
import { ThreadRoute } from "./thread-route";

/** What the address named, before the viewer resolves it to a publication. */
export interface ViewerEntryAddress {
  workspaceSlug: string;
  projectSlug: string;
  publicationId?: string;
  /** The short ID of a thread, whose branch the viewer shows. */
  thread?: string;
  /** A branch alias. */
  branch?: string;
  /**
   * The one commit of the branch or pull request that the address names: a
   * full lowercase SHA, or anything else, which is corrected away.
   */
  commit?: string;
  /** A pull request alias, which also supplies its title, author and link. */
  pullRequestNumber?: number;
  /** One build's details, which name no publication. */
  buildId?: string;
}

/**
 * The workspace of a signed-out reader: the answer that the API gives to any
 * reader outside a workspace, whom the workspace-role rule reads as no owner.
 */
const noWorkspace: Resource<Workspace> = {
  status: "error",
  error: new ApiError({
    code: "not-found",
    reason: "not-found",
    message: "A signed-out reader belongs to no workspace.",
    requestId: "",
    status: 404,
  }),
};

/** A full lowercase SHA of 40 or 64 hexadecimal characters. */
const fullSha = /^([a-f0-9]{40}|[a-f0-9]{64})$/;

/**
 * The commit that the address names when it is a full SHA. Any other value is
 * corrected away: the same address without the key replaces it, and the alias
 * shows its reference at the head.
 */
function useAddressCommit(commit: string | undefined): string | undefined {
  const router = useRouter();
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  const valid = commit !== undefined && fullSha.test(commit);
  const invalid = commit !== undefined && !valid;
  useEffect(() => {
    if (!invalid) return;
    const kept = removeQueryKeys(search, new Set(["commit"]));
    replaceAddress(router, kept ? `${pathname}?${kept}` : pathname);
  }, [invalid, pathname, router, search]);
  return valid ? commit : undefined;
}

function refFor(
  address: ViewerEntryAddress,
  thread: Thread | undefined,
): PublicationRef | undefined {
  if (thread) return { kind: "branch", name: thread.branch };
  if (address.pullRequestNumber !== undefined) {
    return { kind: "pull-request", number: address.pullRequestNumber };
  }
  return address.branch !== undefined
    ? { kind: "branch", name: address.branch }
    : undefined;
}

/**
 * The chrome names the workspace beside the project and, on a pull request
 * entry, the pull request itself. Both are read from the API. The project owns
 * the private-publishing capability; the workspace read decides only
 * whether an owner gets the Billing action when that capability is absent.
 * The project response's workspace slug remains the chrome fallback for a
 * direct project guest who cannot read workspace metadata. The entry reads
 * a pull request's row from the same list, so the route lists it once.
 * A signed-out reader belongs to no workspace, so the route reads none.
 */
function Viewer({
  session,
  project,
  projectRead,
  address,
  thread,
}: {
  session: Session | undefined;
  project: Project;
  projectRead: ProjectRead;
  address: ViewerEntryAddress;
  /** The thread that the address names. */
  thread: Thread | undefined;
}) {
  // A signed-out visit sets no last project: `/dashboard` opens only one that
  // the reader opened while signed in.
  const signedIn = session !== undefined;
  useEffect(() => {
    if (signedIn) writeLastProject(project.id);
  }, [project.id, signedIn]);
  const workspace = useResource(
    () => getWorkspace(project.workspaceId),
    "viewer-workspace:" + project.workspaceId,
    signedIn,
    [workspaceResourceScope(project.workspaceId)],
  );
  const commit = useAddressCommit(address.commit);
  const number = address.pullRequestNumber;
  const pulls = useResource(
    () => everyPullRequest(project.id),
    "viewer-pulls:" + project.id,
    number !== undefined,
    [projectResourceScope(project.id)],
  );
  const pullRequest: PullRequest | undefined =
    number !== undefined && pulls.state.status === "ready"
      ? pulls.state.value.items.find((entry) => entry.number === number)
      : undefined;
  return (
    <ViewerScreen
      session={session}
      project={project}
      projectRead={projectRead}
      workspace={session ? workspace.state : noWorkspace}
      onRetryWorkspace={workspace.reload}
      publicationId={address.publicationId}
      publicationRef={refFor(address, thread)}
      thread={thread}
      commit={commit}
      pullRequest={pullRequest}
      pullRequests={number !== undefined ? pulls.state : undefined}
      buildId={address.buildId}
    />
  );
}

/**
 * The viewer route: the project, then the stage the reader works on. The
 * session read and the project read both wait in the cloud frame, which names
 * the read for screen readers. A public project opens for a reader who is not
 * signed in. No workspace can have the slug `projects`, so an address below it
 * is a project UUID's, whichever route file the router matches it to.
 */
export function ProjectViewerRoute(address: ViewerEntryAddress) {
  if (address.workspaceSlug === "projects")
    return <ProjectPermalinkRoute projectId={address.projectSlug} />;
  return (
    <PublicProjectRoute
      workspaceSlug={address.workspaceSlug}
      projectSlug={address.projectSlug}
      title="Opening your project"
      waiting={(identity) => (
        <ViewerFrameWait wait="Opening your project" identity={identity} />
      )}
    >
      {({ session, project, projectRead }) => (
        <ThreadRoute
          session={session}
          project={project}
          shortId={address.thread}
        >
          {(thread) => (
            <Viewer
              session={session}
              project={project}
              projectRead={projectRead}
              address={address}
              thread={thread}
            />
          )}
        </ThreadRoute>
      )}
    </PublicProjectRoute>
  );
}
