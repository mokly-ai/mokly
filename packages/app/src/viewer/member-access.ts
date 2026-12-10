import type { Project, Session } from "../api/types";

/**
 * Whether the project and session reads prove member access for the build
 * viewer and Agent tab. The project capabilities prove it for readers who
 * can start agents, request builds or administer the project. The session
 * proves it for every reader in the project's workspace. On a public
 * project, the Agent tab probes for access when the reader has only a
 * reviewer grant.
 */
export function memberAccess(session: Session, project: Project): boolean {
  return (
    project.canStartAgents ||
    project.canRequestBuilds ||
    project.canAdmin ||
    session.workspaceIds.includes(project.workspaceId)
  );
}
