import type { Viewport } from "@mokly/mokly";

import type {
  LoginAgent,
  LoginKind,
  LoginScope,
} from "../../../fixtures/agent-logins";

import { ConnectModal } from "./agents-connect";
import { AgentsPane } from "./agents-pane";

/**
 * The Connect drawings of the two Agents panes, one named component each:
 * every kind of login over Cal's own pane, and an API key or an own
 * endpoint over Mokly Team's.
 */

/** One Connect drawing: the pane with the modal for an agent and a kind. */
function ConnectDrawing({
  viewport,
  scope,
  agent,
  kind,
  screen,
}: {
  viewport: Viewport;
  scope: LoginScope;
  agent: LoginAgent;
  kind: LoginKind;
  screen: string;
}) {
  return (
    <AgentsPane
      scope={scope}
      state="default"
      viewport={viewport}
      screen={screen}
      modal={<ConnectModal agent={agent} scope={scope} kind={kind} />}
    />
  );
}

/** The folders of the two panes' Connect drawings. */
const personal = "product/settings/agents/connect";
const workspace = "product/settings/workspace-agents/connect";

/** Cal connects Claude with his subscription's token. */
// status: "ahead" (agent sessions, Claude, Codex)
export function SettingsAgentsConnectScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Claude"
      kind="subscription"
      screen={personal}
    />
  );
}

/** Cal connects Claude with an API key of his Anthropic account. */
export function SettingsAgentsConnectApiKeyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Claude"
      kind="api-key"
      screen={personal + "/api-key"}
    />
  );
}

/** Cal connects Claude to an own endpoint, with its address and its key. */
export function SettingsAgentsConnectEndpointScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Claude"
      kind="endpoint"
      screen={personal + "/endpoint"}
    />
  );
}

/** Cal signs in to ChatGPT for Codex, with the code that the page waits on. */
export function SettingsAgentsConnectChatGptScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Codex"
      kind="chatgpt"
      screen={personal + "/chatgpt"}
    />
  );
}

/** An admin connects Codex for Mokly Team with an API key. */
export function SettingsWorkspaceAgentsConnectScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="workspace"
      agent="Codex"
      kind="api-key"
      screen={workspace}
    />
  );
}

/** An admin connects Codex for Mokly Team to an own endpoint. */
export function SettingsWorkspaceAgentsConnectEndpointScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="workspace"
      agent="Codex"
      kind="endpoint"
      screen={workspace + "/endpoint"}
    />
  );
}
