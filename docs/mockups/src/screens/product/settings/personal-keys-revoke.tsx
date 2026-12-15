import type { Viewport } from "@mokly/mokly";

import { personalKeys } from "../../../fixtures/api-keys";

import { KeyRevokeModal } from "./key-modals";
import { PersonalKeysPane, personalKeysPath } from "./personal-keys-pane";

/** The revoke confirmation over the first row, whose menu opened it. */
export function SettingsPersonalKeysRevokeScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PersonalKeysPane
      viewport={viewport}
      state="default"
      screen={personalKeysPath + "/revoke"}
      modal={
        <KeyRevokeModal
          name={personalKeys[0].name}
          pane={personalKeysPath}
          working={false}
        />
      }
    />
  );
}
