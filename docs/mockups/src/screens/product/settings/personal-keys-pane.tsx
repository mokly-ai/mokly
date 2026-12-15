import type { ReactNode } from "react";

import type { Viewport } from "@mokly/mokly";

import { MenuSheet } from "../../../components/responsive-menu";
import { personalKeys } from "../../../fixtures/api-keys";
import type { ScreenState } from "../../../fixtures/product-states";
import { areas } from "../../../fixtures/scopes";

import type { KeyPaneContent } from "./key-list";
import { KeyPaneBody, revokeMenu } from "./key-list";
import { SettingsSurface } from "./surface";

/** The pane's own drawing, which its controls return to. */
export const personalKeysPath = "product/settings/personal-keys";

/**
 * The reader's own keys. A personal key acts as the reader, within the access
 * chosen when it was made, in every project they can open or in the ones it
 * is limited to, so it stops working when they leave a workspace.
 */
const content: KeyPaneContent = {
  keys: personalKeys,
  areas,
  pane: personalKeysPath,
  create: personalKeysPath + "/create",
  loading: "Loading personal API keys",
  empty: {
    title: "Create a personal API key",
    line: "It acts as you, with the access you choose.",
  },
};

/**
 * The pane itself: the reader's keys, and the one control that makes another.
 * On mobile the first row's open menu is a sheet over the whole layer, so it
 * takes the same modal slot as a confirmation.
 */
export function PersonalKeysPane({
  state,
  viewport,
  menuOpen = false,
  modal,
  screen,
}: {
  state: ScreenState;
  viewport: Viewport;
  menuOpen?: boolean;
  modal?: ReactNode;
  screen?: string;
}) {
  const overlay =
    menuOpen && viewport === "mobile" ? (
      <MenuSheet {...revokeMenu(personalKeys[0].name)} />
    ) : (
      modal
    );
  return (
    <SettingsSurface
      pane="personal-keys"
      state={state}
      screen={screen}
      modal={overlay}
      viewport={viewport}
      title="Personal API keys"
    >
      <KeyPaneBody
        state={state}
        content={content}
        openRow={menuOpen ? 0 : undefined}
      />
    </SettingsSurface>
  );
}

export function SettingsPersonalKeysScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <PersonalKeysPane viewport={viewport} state="default" />;
}

export function SettingsPersonalKeysEmptyScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <PersonalKeysPane viewport={viewport} state="empty" />;
}

export function SettingsPersonalKeysLoadingScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <PersonalKeysPane viewport={viewport} state="loading" />;
}

export function SettingsPersonalKeysErrorScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return <PersonalKeysPane viewport={viewport} state="error" />;
}

/** The first row's own actions, open, with revoking named by what it does. */
export function SettingsPersonalKeysMenuScreen({
  viewport,
}: {
  viewport: Viewport;
}) {
  return (
    <PersonalKeysPane
      viewport={viewport}
      state="default"
      menuOpen
      screen={personalKeysPath + "/revoke/menu"}
    />
  );
}
