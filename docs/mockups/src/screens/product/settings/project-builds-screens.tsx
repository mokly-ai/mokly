import type { Viewport } from "@mokly/mokly";

import { ProjectPane } from "./project-pane";

/**
 * The Automatic builds switch's own write: the switch shows the value asked
 * for, disabled, with "Saving…" beside its label, Branch builds waits
 * disabled, and the pane around it stays as it was, because the switch writes
 * without the pane's Save.
 */
export function SettingsProjectBuildsSavingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectPane
      viewport={viewport}
      state="default"
      buildsSaving="automatic"
      screen="product/settings/project/builds-saving"
    />
  );
}

/**
 * The Branch builds switch's own write: the switch shows the value asked for,
 * disabled, with "Saving…" beside its label, and Automatic builds stays live,
 * because each switch writes on its own.
 */
export function SettingsProjectBranchBuildsSavingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectPane
      viewport={viewport}
      state="default"
      buildsSaving="branch"
      screen="product/settings/project/builds-saving/branch"
    />
  );
}

/**
 * The pane of a project whose Automatic builds is off: Branch builds has no
 * effect then, so its switch is disabled at its stored value.
 */
export function SettingsProjectBuildsOffScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectPane
      viewport={viewport}
      state="default"
      automatic={false}
      screen="product/settings/project/builds-off"
    />
  );
}
