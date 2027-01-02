import type { Viewport } from "@mokly/mokly";

import { WorkspacePane } from "./workspace-pane";

/**
 * The pane read by a reviewer, who changes nothing in the workspace and
 * creates no project in it.
 */
export function SettingsWorkspaceReviewerScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <WorkspacePane
      viewport={viewport}
      state="default"
      role="reviewer"
      screen="app/settings/workspace/reviewer"
    />
  );
}

/** The same reader in a workspace with no project: whom to ask for one. */
export function SettingsWorkspaceReviewerEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <WorkspacePane
      viewport={viewport}
      state="empty"
      plan="free"
      role="reviewer"
      screen="app/settings/workspace/reviewer/empty"
    />
  );
}
