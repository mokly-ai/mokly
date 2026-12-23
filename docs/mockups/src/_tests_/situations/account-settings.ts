import type { ProductSituation } from "../product-situation";

/**
 * The situations of the two panes in the You section that hold the reader's
 * own credentials: their personal API keys and their signed-in apps. Each
 * modal a pane opens is a screen beside the pane, whose further drawings are
 * its variants.
 */
export const accountSettingsSituations = [
  {
    path: "app/settings/personal-keys/create",
    family: "settings",
    screen: "personal-keys",
    name: "create",
    states: ["default"],
    overlay: true,
  },
  // The same form with the key limited to one project, which the registered
  // multi-select holds as a chip.
  {
    path: "app/settings/personal-keys/create/projects",
    family: "settings",
    screen: "personal-keys",
    name: "projects",
    parent: "app/settings/personal-keys/create",
    states: ["default"],
    overlay: true,
  },
  {
    path: "app/settings/personal-keys/create/reveal",
    family: "settings",
    screen: "personal-keys",
    name: "reveal",
    parent: "app/settings/personal-keys/create",
    states: ["default"],
    overlay: true,
  },
  {
    path: "app/settings/personal-keys/revoke",
    family: "settings",
    screen: "personal-keys",
    name: "revoke",
    states: ["default"],
    overlay: true,
  },
  {
    path: "app/settings/personal-keys/revoke/menu",
    family: "settings",
    screen: "personal-keys",
    name: "menu",
    parent: "app/settings/personal-keys/revoke",
    states: ["default"],
    overlay: true,
  },
  // The pane in the desktop app's window, whose own sign-in the API marks as
  // current. One drawing, so it is the pane's fourth variant.
  {
    path: "app/settings/signed-in-apps/desktop",
    family: "settings",
    screen: "signed-in-apps",
    name: "desktop",
    states: ["default"],
  },
  {
    path: "app/settings/signed-in-apps/revoke",
    family: "settings",
    screen: "signed-in-apps",
    name: "revoke",
    states: ["default", "loading"],
    overlay: true,
  },
  {
    path: "app/settings/signed-in-apps/revoke/menu",
    family: "settings",
    screen: "signed-in-apps",
    name: "menu",
    parent: "app/settings/signed-in-apps/revoke",
    states: ["default"],
    overlay: true,
  },
  // Revoking the window's own sign-in, which signs this app out.
  {
    path: "app/settings/signed-in-apps/revoke/current",
    family: "settings",
    screen: "signed-in-apps",
    name: "current",
    parent: "app/settings/signed-in-apps/revoke",
    states: ["default"],
    overlay: true,
  },
  // Revoking a connected outside app, which the reader connects again.
  {
    path: "app/settings/signed-in-apps/revoke/outside",
    family: "settings",
    screen: "signed-in-apps",
    name: "outside",
    parent: "app/settings/signed-in-apps/revoke",
    states: ["default"],
    overlay: true,
  },
] as const satisfies readonly ProductSituation[];
