import type { Workspace } from "../api/types";

/**
 * What a workspace role may do, from the roles table of
 * `docs/protocol/cloud/platform-model.md`. A control asks here whether to
 * show, so no screen offers a write that the API refuses for the role.
 */

/** Only an owner or an admin administers a workspace. */
export function administers(workspace: Pick<Workspace, "role">): boolean {
  return workspace.role === "owner" || workspace.role === "admin";
}

/** Each role but a reviewer's creates projects. */
export function canCreateProject(role: Workspace["role"]): boolean {
  return role === "owner" || role === "admin" || role === "member";
}
