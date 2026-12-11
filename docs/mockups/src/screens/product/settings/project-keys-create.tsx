import type { Viewport } from "@mokly/mokly";

import {
  newKeyNames,
  projectKeyAreas,
  projectKeys,
  projectKeyScopes,
} from "../../../fixtures/api-keys";

import type { KeyForm } from "./key-modals";
import { KeyCreateModal, KeyRevealModal } from "./key-modals";
import { ProjectKeysPane, projectKeysPath } from "./project-keys-pane";

/** The name the reader gives the new key. */
const typed = newKeyNames.project;

/**
 * What a project key asks for. It may hold only publishing and reading its
 * own project, and it starts as the publishing key that CI needs.
 */
const form: KeyForm = {
  title: "Create a project key",
  pane: projectKeysPath,
  placeholder: projectKeys[0].name,
  typed,
  areas: projectKeyAreas,
  allowed: projectKeyScopes,
  chosen: ["publish"],
};

/** The drawing of each part of the create modal, by its slug. */
const createPath = projectKeysPath + "/create";

export function SettingsProjectKeysCreateScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      screen={createPath}
      modal={<KeyCreateModal form={form} />}
    />
  );
}

/** The write in flight: its control says what it is doing and refuses a second press. */
export function SettingsProjectKeysCreateLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      screen={createPath + "/loading"}
      modal={<KeyCreateModal form={form} working />}
    />
  );
}

/** A name the reader can only answer by editing belongs on the field. */
export function SettingsProjectKeysCreateErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      screen={createPath + "/error"}
      modal={<KeyCreateModal form={form} refused />}
    />
  );
}

export function SettingsProjectKeysRevealScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      screen={createPath + "/reveal"}
      modal={<KeyRevealModal name={typed} pane={projectKeysPath} copied />}
    />
  );
}

/**
 * The reveal in a browser that would not take the secret. Mokly answered no
 * request here, so there is no reference to quote and the reader is told how
 * to copy it by hand.
 */
export function SettingsProjectKeysCopyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      screen={createPath + "/copy"}
      modal={
        <KeyRevealModal name={typed} pane={projectKeysPath} copied={false} />
      }
    />
  );
}
