import type { ProductSituation } from "../product-situation";

/**
 * The Members pane's single drawings, each a screen beside the pane: its page
 * draws the pane's four states, and every modal and write here is a screen of
 * its own.
 */
export const memberSituations = [
  // The pane asked for by its address while the settings scope loads. Its
  // controls wait disabled.
  {
    path: "product/settings/members/scope-loading",
    family: "settings",
    screen: "members",
    name: "scope-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  // A person's row menu, open over the list.
  {
    path: "product/settings/members/menu",
    family: "settings",
    screen: "members",
    name: "menu",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  // The invite and role modals, and the revoke confirmation, each with its
  // write running on its own control.
  {
    path: "product/settings/members/invite",
    family: "settings",
    screen: "members",
    name: "invite",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/members/invitation-sending",
    family: "settings",
    screen: "members",
    name: "invitation-sending",
    sibling: true,
    states: ["default"],
    pending: true,
    overlay: true,
  },
  {
    path: "product/settings/members/role",
    family: "settings",
    screen: "members",
    name: "role",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/members/role-saving",
    family: "settings",
    screen: "members",
    name: "role-saving",
    sibling: true,
    states: ["default"],
    pending: true,
    overlay: true,
  },
  {
    path: "product/settings/members/revoke",
    family: "settings",
    screen: "members",
    name: "revoke",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/members/invitation-revoking",
    family: "settings",
    screen: "members",
    name: "invitation-revoking",
    sibling: true,
    states: ["default"],
    pending: true,
    overlay: true,
  },
] as const satisfies readonly ProductSituation[];
