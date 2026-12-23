import { useRouter } from "expo-router";
import { useEffect } from "react";

import type { ApiError } from "../../api/errors";
import type { Session } from "../../api/types";
import { Action } from "../../components/action";
import { ErrorDetails } from "../../components/error-details";
import { StateMessage } from "../../components/page-parts";
import { getProject } from "../../data/projects";
import {
  workspaceResourceScope,
  projectResourceScope,
} from "../../data/resource-invalidation";
import { useResource } from "../../data/use-resource";
import { getWorkspace } from "../../data/workspaces";
import {
  replaceAddress,
  useAddressPathname,
  useAddressSearch,
} from "../../navigation/address";
import {
  canonicalProjectPermalink,
  opensViewerOnly,
} from "../../navigation/canonical";
import { dashboardPath, workspacePath } from "../../navigation/paths";
import { RequireSession, ToSignIn, WithReader } from "../../session/guard";
import { AccountShell } from "../account/account-shell";
import type { WaitingIdentity } from "../account/account-shell";

import { closesProject, readerIdentity } from "./project-access";
import { ResolverWait } from "./resolver-wait";

/** The permalink's wait, for the identity the header draws while it runs. */
function PermalinkWait({ identity }: { identity: WaitingIdentity }) {
  return (
    <ResolverWait
      screen="app-permalink"
      title="Opening your project"
      identity={identity}
    />
  );
}

function RedirectState({
  session,
  error,
  retry,
}: {
  session: Session | undefined;
  error?: ApiError;
  retry: () => void;
}) {
  if (!error) {
    return <PermalinkWait identity={readerIdentity(session)} />;
  }
  return (
    <AccountShell
      screen="app-permalink"
      title="This link couldn’t open"
      identity={readerIdentity(session)}
    >
      <StateMessage
        title="Try the link again"
        error
        details={<ErrorDetails reference={error.requestId} />}
        action={
          <Action
            label="Try again"
            tone="primary"
            icon="retry"
            onPress={retry}
          />
        }
      />
    </AccountShell>
  );
}

function WorkspaceRedirect({
  workspaceId,
  session,
}: {
  workspaceId: string;
  session: Session;
}) {
  const router = useRouter();
  const search = useAddressSearch();
  const workspace = useResource(
    () => getWorkspace(workspaceId),
    `workspace-permalink:${workspaceId}`,
    true,
    [workspaceResourceScope(workspaceId)],
  );
  const missing =
    workspace.state.status === "error" &&
    (workspace.state.error.reason === "not-found" ||
      workspace.state.error.reason === "permission-denied");
  useEffect(() => {
    if (missing) router.replace(dashboardPath);
    if (workspace.state.status === "ready") {
      replaceAddress(
        router,
        workspacePath(workspace.state.value.slug) + search,
      );
    }
  }, [missing, workspace.state, router, search]);
  return (
    <RedirectState
      session={session}
      error={
        workspace.state.status === "error" && !missing
          ? workspace.state.error
          : undefined
      }
      retry={workspace.reload}
    />
  );
}

/** Resolve a durable workspace UUID to its current slug. */
export function WorkspacePermalinkRoute({
  workspaceId,
}: {
  workspaceId: string;
}) {
  return (
    <RequireSession waiting={<PermalinkWait identity={{ kind: "waiting" }} />}>
      {(session) => (
        <WorkspaceRedirect workspaceId={workspaceId} session={session} />
      )}
    </RequireSession>
  );
}

function ProjectRedirect({
  projectId,
  session,
}: {
  projectId: string;
  session: Session | undefined;
}) {
  const router = useRouter();
  const pathname = useAddressPathname();
  const search = useAddressSearch();
  const project = useResource(
    () => getProject(projectId),
    `project-permalink:${projectId}`,
    true,
    (value) => [
      workspaceResourceScope(value.workspaceId),
      projectResourceScope(value.id),
    ],
  );
  const closed =
    project.state.status === "error" &&
    closesProject(project.state.error, session);
  const signedIn = session !== undefined;
  useEffect(() => {
    if (closed && signedIn) router.replace(dashboardPath);
    if (project.state.status === "ready") {
      replaceAddress(
        router,
        canonicalProjectPermalink(pathname, search, project.state.value),
      );
    }
  }, [closed, signedIn, pathname, project.state, router, search]);
  if (closed && !signedIn) return <ToSignIn />;
  return (
    <RedirectState
      session={session}
      error={
        project.state.status === "error" && !closed
          ? project.state.error
          : undefined
      }
      retry={project.reload}
    />
  );
}

/**
 * Resolve a project UUID and any legacy tail to the current slug address, for
 * any reader of the project. An address that needs an account sends a
 * signed-out reader to sign in before any read, and an answer that closes the
 * project to them does too, as the project's own address does.
 */
export function ProjectPermalinkRoute({ projectId }: { projectId: string }) {
  const viewer = opensViewerOnly(useAddressPathname(), useAddressSearch());
  return (
    <WithReader waiting={<PermalinkWait identity={{ kind: "waiting" }} />}>
      {(session) =>
        session || viewer ? (
          <ProjectRedirect
            key={session?.user.id ?? "signed-out"}
            projectId={projectId}
            session={session}
          />
        ) : (
          <ToSignIn />
        )
      }
    </WithReader>
  );
}
