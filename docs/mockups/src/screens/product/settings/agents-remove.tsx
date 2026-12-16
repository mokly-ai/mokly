import type { Viewport } from "@mokly/mokly";

import { loginCopy } from "../../../fixtures/agent-logins";
import type { LoginAgent, LoginScope } from "../../../fixtures/agent-logins";
import { Action } from "../page-parts";

import { agentPanes, AgentsPane } from "./agents-pane";
import { paneScreenPath } from "./panes";
import { SettingsModal } from "./settings-modal";

/**
 * Remove, which the row's menu offers, asks its question in a modal over the
 * row, as every other Remove of the settings dialog does. A removed login
 * ends each turn that runs on it, so the one line names that consequence for
 * the reader to agree to. It names no login that serves next, because the
 * copy contract narrates no fallback. Remove says what it does while its
 * write runs, so screen readers alone hear the operation, and Cancel waits
 * disabled, so neither decision can be pressed a second time.
 */
function RemoveModal({
  agent,
  scope,
  working,
}: {
  agent: LoginAgent;
  scope: LoginScope;
  working: boolean;
}) {
  return (
    <SettingsModal
      title={loginCopy.removeTitle(agent, scope)}
      instance={"login-remove-" + scope}
    >
      <span className="fo-note-detail">{loginCopy.removeLine}</span>
      <div className="review-inline">
        <Action
          label={working ? loginCopy.removing : loginCopy.remove}
          instance="confirm-remove-login"
          tone="danger"
          size="md"
          busy={working ? loginCopy.removingHeard(agent) : undefined}
        />
        <Action
          label="Cancel"
          instance="cancel-remove-login"
          tone="quiet"
          size="md"
          to={paneScreenPath(agentPanes[scope].id)}
          disabled={working}
        />
      </div>
    </SettingsModal>
  );
}

/**
 * One Remove drawing: the pane with its logins, and the question over the
 * login of one agent, Claude unless the drawing names another.
 */
export function RemoveDrawing({
  viewport,
  scope,
  agent = "Claude",
  working,
  screen,
}: {
  viewport: Viewport;
  scope: LoginScope;
  agent?: LoginAgent;
  working: boolean;
  screen: string;
}) {
  return (
    <AgentsPane
      scope={scope}
      state="default"
      viewport={viewport}
      screen={screen}
      modal={<RemoveModal agent={agent} scope={scope} working={working} />}
    />
  );
}

/** The folders of the two panes' Remove drawings. */
const personal = "product/settings/agents/remove";
const workspace = "product/settings/workspace-agents/remove";

/** Cal removes his Claude subscription from his own pane. */
// status: "ahead" (agent sessions, Claude)
export function SettingsAgentsRemoveScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <RemoveDrawing
      viewport={viewport}
      scope="personal"
      working={false}
      screen={personal}
    />
  );
}

/** Remove's write in flight over Cal's pane: Removing…, Cancel disabled. */
export function SettingsAgentsRemoveLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <RemoveDrawing
      viewport={viewport}
      scope="personal"
      working
      screen={personal + "/loading"}
    />
  );
}

/** Cal, an owner, removes Mokly Team's API key from the workspace's pane. */
export function SettingsWorkspaceAgentsRemoveScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <RemoveDrawing
      viewport={viewport}
      scope="workspace"
      working={false}
      screen={workspace}
    />
  );
}

/** Remove's write in flight over Mokly Team's pane. */
export function SettingsWorkspaceAgentsRemoveLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <RemoveDrawing
      viewport={viewport}
      scope="workspace"
      working
      screen={workspace + "/loading"}
    />
  );
}
