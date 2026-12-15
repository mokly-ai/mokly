import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { MenuSheet } from "../../../components/responsive-menu";
import { projectKeyAreas, projectKeys } from "../../../fixtures/api-keys";
import type { ScreenState } from "../../../fixtures/product-states";

import type { KeyPaneContent } from "./key-list";
import { KeyPaneBody, revokeMenu } from "./key-list";
import { memberHiddenPanes } from "./panes";
import { SettingsSurface } from "./surface";

/** The pane's own drawing, which its controls return to. */
export const projectKeysPath = "product/settings/project-keys";

/**
 * The keys this project's CI and scripts use. A project key acts for the
 * project, not for the person who made it, so it keeps working when they
 * leave. Only project admins draw this pane's controls.
 */
const content: KeyPaneContent = {
  keys: projectKeys,
  areas: projectKeyAreas,
  pane: projectKeysPath,
  create: projectKeysPath + "/create",
  loading: "Loading project API keys",
  empty: {
    title: "Create a project API key",
    line: "Use a key to publish this project from CI.",
  },
};

/**
 * The pane as a member or a reviewer reads it: the same keys, and while the
 * project has none, who makes the first.
 */
const memberContent: KeyPaneContent = {
  ...content,
  empty: {
    title: "No project API keys yet",
    line: "Ask a project admin to create one.",
  },
};

/**
 * The pane itself: the project's keys, and the one control that makes
 * another. On mobile the first row's open menu is a sheet over the whole
 * layer, so it takes the same modal slot as a confirmation. A member or a
 * reviewer reads the keys with no control, because only a project admin makes
 * or revokes one, and that reader's rail has no Billing.
 */
export function ProjectKeysPane({
  state,
  viewport,
  menuOpen = false,
  manage = true,
  modal,
  screen,
}: {
  state: ScreenState;
  viewport: Viewport;
  menuOpen?: boolean;
  /** Whether the reader is a project admin, who makes and revokes keys. */
  manage?: boolean;
  modal?: ReactNode;
  screen?: string;
}) {
  const overlay =
    menuOpen && viewport === "mobile" ? (
      <MenuSheet {...revokeMenu(projectKeys[0].name)} />
    ) : (
      modal
    );
  return (
    <SettingsSurface
      pane="project-keys"
      state={state}
      screen={screen}
      modal={overlay}
      viewport={viewport}
      title="Project API keys"
      hidden={manage ? [] : memberHiddenPanes}
    >
      <KeyPaneBody
        state={state}
        content={manage ? content : memberContent}
        openRow={menuOpen ? 0 : undefined}
        manage={manage}
      />
    </SettingsSurface>
  );
}

export function SettingsProjectKeysScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ProjectKeysPane viewport={viewport} state="default" />;
}

export function SettingsProjectKeysEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ProjectKeysPane viewport={viewport} state="empty" />;
}

export function SettingsProjectKeysLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ProjectKeysPane viewport={viewport} state="loading" />;
}

export function SettingsProjectKeysErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <ProjectKeysPane viewport={viewport} state="error" />;
}

/** The keys as a member reads them: the list, with no control. */
export function SettingsProjectKeysMemberScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      manage={false}
      screen={projectKeysPath + "/member"}
    />
  );
}

/** A project with no key, as a member reads it: who makes one, with no control. */
export function SettingsProjectKeysMemberEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="empty"
      manage={false}
      screen={projectKeysPath + "/member/empty"}
    />
  );
}

/** The first row's own actions, open, with revoking named by what it does. */
export function SettingsProjectKeysMenuScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <ProjectKeysPane
      viewport={viewport}
      state="default"
      menuOpen
      screen={projectKeysPath + "/revoke/menu"}
    />
  );
}
