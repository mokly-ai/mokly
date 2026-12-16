import type { Viewport } from "@mokly/mokly";

import { AgentsPane } from "./agents-pane";

/**
 * The four states of each Agents pane, one named component each: Cal's own
 * logins in the You section, with his favourites under them, and Mokly
 * Team's logins in the Workspace section. Each pane's fourth variant draws
 * its Claude login after the provider refused it, and a screen beside each
 * pane draws it on a deployment without the key that seals logins.
 * `agents-codex-screens.tsx` draws each pane's Codex login refused, and
 * `agents-favourites-screens.tsx` the states of the Favourites section.
 */

// status: "ahead" (agent sessions, Claude and Codex)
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

/**
 * Cal's pane while it reads his logins, his favourites and the model list
 * together: one wait for the whole pane.
 */
export function SettingsAgentsLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="personal" state="loading" viewport={viewport} />;
}

/**
 * A read of the logins, the favourites or the model list failed: the pane's
 * one failed read, whose Try again reads all three again.
 */
export function SettingsAgentsErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <AgentsPane scope="personal" state="error" viewport={viewport} />;
}

/**
 * Cal's Claude subscription stopped working, so his Claude turns skip it:
 * the row says so beside Claude, with Replace before its menu.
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
      refused="Claude"
      screen="product/settings/agents/refused"
    />
  );
}

/**
 * Cal's pane on a deployment without the key that seals logins, which
 * answers every read of a login with operation-unavailable: the pane says
 * that logins open soon, where they would be, with no Try again, and his
 * favourites stand under it.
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
 * Mokly Team's Claude API key stopped working, so Claude turns skip it,
 * read by Cal, an owner: the row says so beside Claude, with Replace before
 * its menu.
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
      refused="Claude"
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
 * Mokly Team's refused Claude API key read by a member or a reviewer: the
 * badge beside Claude and the kind, with no Replace and no menu.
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
      refused="Claude"
      screen="product/settings/workspace-agents/member/refused"
    />
  );
}
