import type { Viewport } from "@mokly/mokly";

import { AgentsPane } from "./agents-pane";

/**
 * The four states of each Agents pane, one named component each: Cal's own
 * logins in the You section, and Mokly Team's in the Workspace section. Each
 * pane's fourth variant draws its login after the provider refused it, and
 * a screen beside each pane draws it on a deployment without the key that
 * seals logins.
 */

// status: "ahead" (agent sessions, Claude)
export function SettingsAgentsScreen({ viewport }: { viewport: Viewport }) {
  return <AgentsPane scope="personal" state="default" viewport={viewport} />;
}

export function SettingsAgentsEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="personal" state="empty" viewport={viewport} />;
}

export function SettingsAgentsLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="personal" state="loading" viewport={viewport} />;
}

export function SettingsAgentsErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="personal" state="error" viewport={viewport} />;
}

/**
 * Cal's Claude subscription stopped working, so his turns skip it: the row
 * says so beside Claude, with Replace before its menu.
 */
export function SettingsAgentsRefusedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="personal"
      state="default"
      viewport={viewport}
      refused
      screen="product/settings/agents/refused"
    />
  );
}

/**
 * Cal's pane on a deployment without the key that seals logins, which
 * answers every read of a login with operation-unavailable: the pane says
 * that logins open soon, where they would be, with no Try again.
 */
export function SettingsAgentsUnavailableScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="personal"
      state="default"
      viewport={viewport}
      unavailable
      screen="product/settings/agents/unavailable"
    />
  );
}

export function SettingsWorkspaceAgentsScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="workspace" state="default" viewport={viewport} />;
}

export function SettingsWorkspaceAgentsEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="workspace" state="empty" viewport={viewport} />;
}

export function SettingsWorkspaceAgentsLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="workspace" state="loading" viewport={viewport} />;
}

export function SettingsWorkspaceAgentsErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="workspace" state="error" viewport={viewport} />;
}

/**
 * Mokly Team's API key stopped working, so turns skip it, read by Cal, an
 * owner: the row says so beside Claude, with Replace before its menu.
 */
export function SettingsWorkspaceAgentsRefusedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="workspace"
      state="default"
      viewport={viewport}
      refused
      screen="product/settings/workspace-agents/refused"
    />
  );
}

/**
 * Mokly Team's pane on a deployment without the key that seals logins. Every
 * reader reads the same notice, because the deployment holds no login that
 * anyone can act on.
 */
export function SettingsWorkspaceAgentsUnavailableScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="workspace"
      state="default"
      viewport={viewport}
      unavailable
      screen="product/settings/workspace-agents/unavailable"
    />
  );
}

/**
 * The workspace's logins read by a member or a reviewer: the same rows with
 * no menu and no Connect, because credential actions are an owner's or an
 * admin's.
 */
export function SettingsWorkspaceAgentsMemberScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="workspace"
      state="default"
      viewport={viewport}
      reader="member"
      screen="product/settings/workspace-agents/member"
    />
  );
}

/**
 * Mokly Team's refused API key read by a member or a reviewer: the badge
 * beside Claude and the kind, with no Replace and no menu.
 */
export function SettingsWorkspaceAgentsMemberRefusedScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <AgentsPane
      scope="workspace"
      state="default"
      viewport={viewport}
      reader="member"
      refused
      screen="product/settings/workspace-agents/member/refused"
    />
  );
}
