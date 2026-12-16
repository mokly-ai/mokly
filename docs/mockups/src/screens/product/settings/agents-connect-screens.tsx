import type { Viewport } from "@mokly/mokly";

import type { LoginAgent, LoginScope } from "../../../fixtures/agent-logins";

import { ConnectModal } from "./agents-connect";
import type { ConnectForm } from "./agents-connect";
import { AgentsPane } from "./agents-pane";

/**
 * The Connect drawings of the two Agents panes, one named component each:
 * every kind of login over Cal's own pane, with Connect's write on his
 * subscription token, and an API key or an own endpoint over Mokly Team's.
 * `agents-codex-screens.tsx` draws Connect Codex over each pane. Each modal
 * opens from Connect on the row of an agent with no login yet, so the pane
 * beneath draws that row.
 */

/** One Connect drawing: the pane with the modal for an agent and a form. */
export function ConnectDrawing({
  viewport,
  scope,
  agent,
  form,
  screen,
}: {
  viewport: Viewport;
  scope: LoginScope;
  agent: LoginAgent;
  form: ConnectForm;
  screen: string;
}) {
  return (
    <AgentsPane
      scope={scope}
      state="empty"
      viewport={viewport}
      screen={screen}
      modal={<ConnectModal agent={agent} scope={scope} form={form} />}
    />
  );
}

/** The folders of the two panes' Connect drawings. */
const personal = "product/settings/agents/connect";
const workspace = "product/settings/workspace-agents/connect";

/** Cal connects Claude with his subscription's token. */
// status: "ahead" (agent sessions, Claude)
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
      form={{ kind: "subscription" }}
      screen={personal}
    />
  );
}

/**
 * Connect's write in flight: Connect is busy with Connecting…, the pasted
 * token waits in its disabled field, and the kinds and Cancel wait disabled.
 */
export function SettingsAgentsConnectLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Claude"
      form={{ kind: "subscription", write: "connecting" }}
      screen={personal + "/loading"}
    />
  );
}

/**
 * Connect refused while Mokly was busy: the cause above Connect, which reads
 * Try again, and the reference beneath it. The token stays in its field.
 */
export function SettingsAgentsConnectErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Claude"
      form={{ kind: "subscription", write: "refused" }}
      screen={personal + "/error"}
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
      form={{ kind: "api-key" }}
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
      form={{ kind: "endpoint" }}
      screen={personal + "/endpoint"}
    />
  );
}

/** An admin connects Claude for Mokly Team with an API key. */
export function SettingsWorkspaceAgentsConnectScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="workspace"
      agent="Claude"
      form={{ kind: "api-key" }}
      screen={workspace}
    />
  );
}

/** An admin connects Claude for Mokly Team to an own endpoint. */
export function SettingsWorkspaceAgentsConnectEndpointScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="workspace"
      agent="Claude"
      form={{ kind: "endpoint" }}
      screen={workspace + "/endpoint"}
    />
  );
}
