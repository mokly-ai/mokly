import type { Viewport } from "@mokly/mokly";

import { ConnectDrawing } from "./agents-connect-screens";
import { agentPanes, AgentsPane } from "./agents-pane";
import { RemoveDrawing } from "./agents-remove";

/**
 * The drawings of Codex's row in the two Agents panes, where its words or its
 * kinds of login differ from Claude's, one named component each: Connect
 * Codex on an API key of an OpenAI account and on an own endpoint, Remove's
 * question that names Codex, and the row of a refused Codex login. Both panes
 * offer Codex the same two kinds, because Mokly offers no ChatGPT sign-in
 * yet. Connect's and Remove's writes are the same for every agent, so the
 * Claude drawings draw them.
 */

const personal = agentPanes.personal;
const workspace = agentPanes.workspace;

/** Cal connects Codex with an API key of his OpenAI account. */
// status: "ahead" (agent sessions, Codex)
export function SettingsAgentsConnectCodexScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Codex"
      form={{ kind: "api-key" }}
      screen={personal.connect.Codex}
    />
  );
}

/** Cal connects Codex to an own endpoint, with its address and its key. */
export function SettingsAgentsConnectCodexEndpointScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="personal"
      agent="Codex"
      form={{ kind: "endpoint" }}
      screen={personal.connect.Codex + "/endpoint"}
    />
  );
}

/** Cal removes his Codex API key from his own pane. */
export function SettingsAgentsRemoveCodexScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <RemoveDrawing
      viewport={viewport}
      scope="personal"
      agent="Codex"
      working={false}
      screen="product/settings/agents/remove-codex"
    />
  );
}

/**
 * Cal's Codex API key stopped working, so his Codex turns skip it: the row
 * says so beside Codex, with Replace, which opens Connect Codex, before its
 * menu. His Claude login above it keeps working.
 */
export function SettingsAgentsRefusedCodexScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="personal"
      state="default"
      viewport={viewport}
      refused="Codex"
      screen={personal.refused.Codex}
    />
  );
}

/** An admin connects Codex for Mokly Team with an API key. */
export function SettingsWorkspaceAgentsConnectCodexScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="workspace"
      agent="Codex"
      form={{ kind: "api-key" }}
      screen={workspace.connect.Codex}
    />
  );
}

/** An admin connects Codex for Mokly Team to an own endpoint. */
export function SettingsWorkspaceAgentsConnectCodexEndpointScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ConnectDrawing
      viewport={viewport}
      scope="workspace"
      agent="Codex"
      form={{ kind: "endpoint" }}
      screen={workspace.connect.Codex + "/endpoint"}
    />
  );
}

/** Cal, an owner, removes Mokly Team's Codex endpoint from its pane. */
export function SettingsWorkspaceAgentsRemoveCodexScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <RemoveDrawing
      viewport={viewport}
      scope="workspace"
      agent="Codex"
      working={false}
      screen="product/settings/workspace-agents/remove-codex"
    />
  );
}

/**
 * Mokly Team's own Codex endpoint stopped working, read by Cal, an owner:
 * the row says so beside Codex, with Replace before its menu.
 */
export function SettingsWorkspaceAgentsRefusedCodexScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="workspace"
      state="default"
      viewport={viewport}
      refused="Codex"
      screen={workspace.refused.Codex}
    />
  );
}
