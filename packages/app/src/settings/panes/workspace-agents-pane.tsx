import type { Workspace, WorkspaceLoginKind } from "../../api/types";
import {
  listWorkspaceAgentLogins,
  removeWorkspaceAgentLogin,
  setWorkspaceAgentLogin,
} from "../../data/agent-logins";
import { useResource } from "../../data/use-resource";

import { workspaceLogin } from "./agents-forms";
import { AgentLogins, LoginsWait } from "./agents-logins";
import { loginsAnswer, readAs } from "./agents-read";
import type { LoginScope } from "./agents-rows";

/** What the workspace's pane says of its logins. */
const workspaceIntro = "Members without a login of their own use these.";

/**
 * The workspace's logins, which serve the members who have none of their
 * own. A workspace login of either agent is an API key or an own endpoint,
 * never a subscription, which is for one person. Every member reads them;
 * owners and admins connect, replace and remove them, because credential
 * actions are theirs, so everyone else reads the same rows with no control.
 */
export function WorkspaceAgentsPane({ workspace }: { workspace: Workspace }) {
  const logins = useResource(
    () => listWorkspaceAgentLogins(workspace.id),
    "agent-logins:" + workspace.id,
  );
  const scope: LoginScope<WorkspaceLoginKind> = {
    whose: workspace.name + "’s",
    kinds: { claude: ["api-key", "endpoint"], codex: ["api-key", "endpoint"] },
    administers: workspace.role === "owner" || workspace.role === "admin",
    connect: (agent, kind, pasted) =>
      setWorkspaceAgentLogin(workspace.id, agent, workspaceLogin(kind, pasted)),
    remove: (agent) => removeWorkspaceAgentLogin(workspace.id, agent),
  };
  return (
    <AgentLogins
      read={readAs(loginsAnswer(logins.state), (answer) => ({
        logins: answer,
        after: undefined,
      }))}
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
