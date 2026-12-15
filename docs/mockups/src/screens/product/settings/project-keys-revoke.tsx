import type { Viewport } from "@mokly/mokly";

import { projectKeys } from "../../../fixtures/api-keys";

import { KeyRevokeModal } from "./key-modals";
import { ProjectKeysPane, projectKeysPath } from "./project-keys-pane";

/** The key the confirmation names: the first row, whose menu opened it. */
const name = projectKeys[0].name;

export function SettingsProjectKeysRevokeScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      screen={projectKeysPath + "/revoke"}
      modal={
        <KeyRevokeModal name={name} pane={projectKeysPath} working={false} />
      }
    />
  );
}

/**
 * The write in flight: Revoke key is busy with its working word, and Keep key
 * waits disabled, so neither decision can be pressed a second time.
 */
export function SettingsProjectKeysRevokeLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      screen={projectKeysPath + "/revoke/loading"}
      modal={<KeyRevokeModal name={name} pane={projectKeysPath} working />}
    />
  );
}
