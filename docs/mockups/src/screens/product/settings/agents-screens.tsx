import type { Viewport } from "@mokly/mokly";

import { AgentsPane } from "./agents-pane";

/**
 * The four states of each Agents pane, one named component each: Cal's own
 * logins in the You section, and Mokly Team's in the Workspace section.
 */

// status: "ahead" (agent sessions, Claude, Codex)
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
