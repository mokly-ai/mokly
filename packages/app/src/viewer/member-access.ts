import type { Project, Session } from "../api/types";

/**
 * Whether the project and session reads prove member access for builds,
 * the Agent tab and live presence. The project proves it for readers who
 * can start agents, request builds or administer the project. The session
 * proves it for members of the project's workspace. Both require a session.
 */
export function memberAccess(
  session: Session | undefined,
  project: Project,
): boolean {
  if (!session) return false;
  return (
    project.canStartAgents ||
    project.canRequestBuilds ||
    project.canAdmin ||
    session.workspaceIds.includes(project.workspaceId)
  );
}

/**
 * Whether the reads prove that the project's socket admits the reader: they
 * prove member access, or the project is private, because only a reader with
 * member access reads a private project.
 */
export function provesAccess(
  session: Session | undefined,
  project: Project,
): boolean {
  return (
    session !== undefined &&
    (project.visibility === "private" || memberAccess(session, project))
  );
}
