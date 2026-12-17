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
 * What the member-only session list of the shown branch says of a signed-in
 * reader of a public project whose reads prove no member access: `pending`
 * while it reads, `member` once it answers, and `none` when it refuses, or
 * when no probe runs.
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

/** Whether a signed-in reader of a public project needs the member probe. */
export function needsProbe(
  session: Session | undefined,
  project: Project,
): boolean {
  return (
    session !== undefined &&
    !memberAccess(session, project) &&
    project.visibility === "public"
  );
}

/** Decide which agent controls the viewer can show. */
export function agentAccess(input: {
  session: Session | undefined;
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
    !session?.user.githubConnected ||
    !project.repositoryConnected
  ) {
    return { kind: "hidden" };
  }

  // A private project read proves member access. On a public project a direct
  // reviewer needs the member-only session list to prove member access.
  if (needsProbe(session, project)) {
    if (input.probe === "pending") return { kind: "probing" };
    if (input.probe === "none") return { kind: "hidden" };
  }

  if (workspace.status === "loading") return { kind: "loading" };
  if (workspace.status === "error" && workspace.error.reason !== "not-found") {
    return { kind: "workspace-error", error: workspace.error };
  }

  const owner =
    workspace.status === "ready" && workspace.value.role === "owner";
  const planAllows =
    workspace.status === "ready"
      ? workspace.value.plan !== "free"
      : project.publishingAllowed;
  if (project.visibility === "private" && !planAllows) {
    return { kind: "team-required", owner };
  }

  if (!project.canStartAgents) {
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
 * Whether the viewer follows the read of the agent branch that it shows, for
 * the Agent tab and for the reader report. Every reader with member access
 * follows it where the deployment runs branch sandboxes, also one without the
 * Agent tab, such as a member with no connected GitHub account, because the
 * app reports each reader that shows the branch, and the report and the
 * branch read need only member access. Without member access the read answers
 * `not-found`. A reader whose access no read proves follows while the probe
 * runs, because the follow's first read is the probe, and after it answers
 * `member`.
 */
export function followsAgentBranch(input: {
  session: Session | undefined;
  project: Project;
  configuration: Resource<Configuration>;
  probe: MemberProbe;
}): boolean {
  const { session, project, configuration } = input;
  return (
    session !== undefined &&
    configuration.status === "ready" &&
    configuration.value.branchSandboxes &&
    (memberAccess(session, project) || input.probe !== "none")
  );
}
