import type { Project, Session } from "../api/types";

/**
 * Whether the reads prove that the reader has member access, which builds
 * and agent branches are shown to. The project read does not name the
 * reader's role, so a reader who can request builds or administers the
 * project has it, and so does every member of the project's workspace; a
 * reviewer with only a direct project grant cannot be told from a reader of a
 * public project.
 */
export function memberAccess(session: Session, project: Project): boolean {
  return (
    project.canRequestBuilds ||
    project.canAdmin ||
    session.workspaceIds.includes(project.workspaceId)
  );
}
