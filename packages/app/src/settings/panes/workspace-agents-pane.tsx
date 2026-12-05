import type { Workspace, WorkspaceLoginKind } from "../../api/types";
import {
  listWorkspaceAgentLogins,
  removeWorkspaceAgentLogin,
  setWorkspaceAgentLogin,
} from "../../data/agent-logins";
import { useResource } from "../../data/use-resource";

import { workspaceLogin } from "./agents-forms";
import { AgentLogins, claude, LoginsWait } from "./agents-pane";
import type { LoginScope } from "./agents-rows";

/** What the workspace's pane says of its logins. */
const workspaceIntro =
  "Members without a login of their own use these, then Mokly credits.";

/**
 * The workspace's logins, which serve the members who have none of their
 * own. A workspace login is an API key or an own endpoint, never a
 * subscription, which is for one person. Every member reads it; owners and
 * admins connect, replace and remove it, because credential actions are
 * theirs, so everyone else reads the same row with no control.
 */
export function WorkspaceAgentsPane({ workspace }: { workspace: Workspace }) {
  const logins = useResource(
    () => listWorkspaceAgentLogins(workspace.id),
    "agent-logins:" + workspace.id,
  );
  const scope: LoginScope<WorkspaceLoginKind> = {
    whose: workspace.name + "’s",
    kinds: ["api-key", "endpoint"],
    administers: workspace.role === "owner" || workspace.role === "admin",
    connect: (kind, pasted) =>
      setWorkspaceAgentLogin(
        workspace.id,
        claude,
        workspaceLogin(kind, pasted),
      ),
    remove: () => removeWorkspaceAgentLogin(workspace.id, claude),
  };
  return (
    <AgentLogins
      read={logins.state}
      reload={logins.reload}
      intro={workspaceIntro}
      scope={scope}
    />
  );
}

/** The workspace's pane while the settings scope loads, as an owner sees it. */
export function WorkspaceAgentsWait() {
  return <LoginsWait intro={workspaceIntro} administers />;
}
