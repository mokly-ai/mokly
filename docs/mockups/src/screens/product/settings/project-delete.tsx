import type { Viewport } from "@mokly/mokly";

import { ProjectPane } from "./project-pane";

/**
 * The delete question over the Project pane, with the project's name typed,
 * so Delete project is ready to send.
 */
export function SettingsProjectDeleteScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectPane
      viewport={viewport}
      state="default"
      deleting="default"
      screen="product/settings/project/delete"
    />
  );
}

/** The question as Delete project opens it: the field empty, Delete disabled. */
export function SettingsProjectDeleteEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectPane
      viewport={viewport}
      state="default"
      deleting="empty"
      screen="product/settings/project/delete/empty"
    />
  );
}

/** The deletion in flight: Delete project is busy, the typed name stays. */
export function SettingsProjectDeleteLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectPane
      viewport={viewport}
      state="default"
      deleting="loading"
      screen="product/settings/project/delete/loading"
    />
  );
}

/** A refused deletion inside the question, with Try again. */
export function SettingsProjectDeleteErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectPane
      viewport={viewport}
      state="default"
      deleting="error"
      screen="product/settings/project/delete/error"
    />
  );
}
