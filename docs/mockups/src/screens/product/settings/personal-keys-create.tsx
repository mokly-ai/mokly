import type { Viewport } from "@mokly/mokly";

import {
  cliScopes,
  newKeyNames,
  personalKeys,
  personalKeyScopes,
} from "../../../fixtures/api-keys";
import { workspace } from "../../../fixtures/product";
import { areas } from "../../../fixtures/scopes";

import type { KeyForm } from "./key-modals";
import { KeyCreateModal, KeyRevealModal } from "./key-modals";
import { PersonalKeysPane, personalKeysPath } from "./personal-keys-pane";

/** The name the reader gives the new key. */
const typed = newKeyNames.personal;

/**
 * What a personal key asks for. It may hold every scope but making keys, in
 * every project or only some, and it starts with what the Mokly CLI asks for,
 * in every project.
 */
const form: KeyForm = {
  title: "Create a personal key",
  pane: personalKeysPath,
  placeholder: personalKeys[0].name,
  typed,
  areas,
  allowed: personalKeyScopes,
  chosen: cliScopes,
  projects: [],
};

/** The drawing of each part of the create modal, by its slug. */
const createPath = personalKeysPath + "/create";

export function SettingsPersonalKeysCreateScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PersonalKeysPane
      viewport={viewport}
      state="default"
      screen={createPath}
      modal={<KeyCreateModal form={form} />}
    />
  );
}

/** The same form with the key limited to one project, a chip in the field. */
export function SettingsPersonalKeysCreateProjectsScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PersonalKeysPane
      viewport={viewport}
      state="default"
      screen={createPath + "/projects"}
      modal={
        <KeyCreateModal
          form={{ ...form, projects: [workspace.projects[1].id] }}
        />
      }
    />
  );
}

/** The one render of the new key's secret, in the modal that made it. */
export function SettingsPersonalKeysRevealScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PersonalKeysPane
      viewport={viewport}
      state="default"
      screen={createPath + "/reveal"}
      modal={<KeyRevealModal name={typed} pane={personalKeysPath} copied />}
    />
  );
}
