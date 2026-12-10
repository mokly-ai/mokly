import type { ApiError } from "../api/errors";
import type { Configuration, Project, Session, Workspace } from "../api/types";
import type { AgentFollowState } from "../data/agent-follow-state";
import type { Resource } from "../data/use-resource";

import { memberAccess } from "./member-access";

export type AgentAccess =
  | { kind: "hidden" }
  /** The probe of member access runs: the tab and the + stay hidden. */
  | { kind: "probing" }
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

/**
 * What the member-only session list of the shown branch says of a reader of
 * a public project whose member access no read proves: `pending` while it
 * reads, `member` once it answers, and `none` when it refuses, or when no
 * probe runs.
 */
export type MemberProbe = "pending" | "member" | "none";

/**
 * The probe's answer, from the follow of the shown branch, whose first read
 * is that session list. A refusal that says nothing of access, such as an
 * unavailable API, keeps it pending, so the follow asks again.
 */
export function probeAnswer(
  follow: Pick<AgentFollowState, "branch"> | undefined,
): MemberProbe {
  const branch = follow?.branch;
  if (branch?.status === "ready") return "member";
  if (branch?.status !== "error") return "pending";
  const reason = branch.error.reason;
  return reason === "not-found" || reason === "permission-denied"
    ? "none"
    : "pending";
}

/** Whether only the probe can tell this reader's member access. */
export function needsProbe(session: Session, project: Project): boolean {
  return !memberAccess(session, project) && project.visibility === "public";
}

/** Decide which agent controls the signed-in viewer can show. */
export function agentAccess(input: {
  session: Session;
  project: Project;
  workspace: Resource<Workspace>;
  configuration: Resource<Configuration>;
  probe: MemberProbe;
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
  // reviewer and a direct member without build access can look like any
  // reader, so the member-only session list of the shown branch tells.
  if (needsProbe(session, project)) {
    if (input.probe === "pending") return { kind: "probing" };
    if (input.probe === "none") return { kind: "hidden" };
  }
  const canStartByProject = project.canAdmin || project.canRequestBuilds;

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

/**
 * Whether the viewer follows the read of the agent branch that it shows, so
 * that the pill can say Starting, Live or Paused. Every reader with member
 * access follows it where the deployment runs branch sandboxes, also one
 * without the Agent tab, such as a member with no connected GitHub account,
 * because the pill says what the stage shows, and the branch read needs only
 * member access. Without member access the read answers `not-found`. A reader
 * whose access no read proves follows while the probe runs, because the
 * follow's first read is the probe, and after it answers `member`.
 */
export function followsAgentBranch(input: {
  session: Session;
  project: Project;
  configuration: Resource<Configuration>;
  probe: MemberProbe;
}): boolean {
  const { session, project, configuration } = input;
  return (
    configuration.status === "ready" &&
    configuration.value.branchSandboxes &&
    (memberAccess(session, project) || input.probe !== "none")
  );
}
