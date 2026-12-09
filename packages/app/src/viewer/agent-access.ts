import type { ApiError } from "../api/errors";
import type { Configuration, Project, Session, Workspace } from "../api/types";
import type { Resource } from "../data/use-resource";

export type AgentAccess =
  | { kind: "hidden" }
  | { kind: "loading" }
  | { kind: "workspace-error"; error: ApiError }
  | { kind: "team-required"; owner: boolean }
  | { kind: "read-only" }
  | {
      kind: "can-start";
      owner: boolean;
      signInRequired: boolean;
      spent: Project["agentMinutesSpent"];
    };

/** Decide which agent controls the signed-in viewer can show. */
export function agentAccess(input: {
  session: Session;
  project: Project;
  workspace: Resource<Workspace>;
  configuration: Resource<Configuration>;
}): AgentAccess {
  const { session, project, workspace, configuration } = input;
  if (
    configuration.status !== "ready" ||
    !configuration.value.agentLogins ||
    !configuration.value.branchSandboxes ||
    !session.user.githubConnected ||
    !project.repositoryConnected
  ) {
    return { kind: "hidden" };
  }

  // A private project read proves member access. On a public project a direct
  // reviewer and a direct member without build access can look like any reader.
  const canStartByProject = project.canAdmin || project.canRequestBuilds;
  if (
    !canStartByProject &&
    !session.workspaceIds.includes(project.workspaceId) &&
    project.visibility === "public"
  ) {
    return { kind: "hidden" };
  }

  if (workspace.status === "loading") return { kind: "loading" };
  if (workspace.status === "error" && workspace.error.reason !== "not-found") {
    return { kind: "workspace-error", error: workspace.error };
  }

  const role = workspace.status === "ready" ? workspace.value.role : undefined;
  const owner = role === "owner";
  const planAllows =
    workspace.status === "ready"
      ? workspace.value.plan !== "free"
      : project.publishingAllowed;
  if (project.visibility === "private" && !planAllows) {
    return { kind: "team-required", owner };
  }

  // A grant can raise a workspace reviewer's role. Only offer writes when a
  // read proves that the reader is a member or admin of the project.
  if (!canStartByProject && (!role || role === "reviewer")) {
    return { kind: "read-only" };
  }

  return {
    kind: "can-start",
    owner,
    signInRequired: !session.user.githubTokenUsable,
    spent: project.agentMinutesSpent,
  };
}
