import { productStates } from "../product-families";
import type { ProductSituation } from "../product-situation";

export const projectSettingsSituations = [
  {
    path: "product/settings/project/visibility",
    family: "settings",
    screen: "project",
    name: "visibility",
    states: ["default"],
    pending: true,
    overlay: true,
  },
  {
    path: "product/settings/project-keys/create",
    family: "settings",
    screen: "project-keys",
    name: "create",
    states: ["default", "loading", "error"],
    overlay: true,
  },
  {
    path: "product/settings/project-keys/create/reveal",
    family: "settings",
    screen: "project-keys",
    name: "reveal",
    parent: "product/settings/project-keys/create",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/project/visibility/plan",
    family: "settings",
    screen: "project",
    name: "plan",
    parent: "product/settings/project/visibility",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/project/visibility/plan-admin",
    family: "settings",
    screen: "project",
    name: "plan-admin",
    parent: "product/settings/project/visibility",
    states: ["default"],
    overlay: true,
  },
  // The visibility write in flight for a public project made private.
  {
    path: "product/settings/project/visibility/private",
    family: "settings",
    screen: "project",
    name: "private",
    parent: "product/settings/project/visibility",
    states: ["default"],
    pending: true,
    overlay: true,
  },
  {
    path: "product/settings/project/slug",
    family: "settings",
    screen: "project",
    name: "slug",
    states: productStates,
  },
  {
    path: "product/settings/project/slug/conflict",
    family: "settings",
    screen: "project",
    name: "conflict",
    parent: "product/settings/project/slug",
    states: ["default"],
  },
  // A public project at rest, which the compact way back of the Checkout
  // landing that the visibility question's Upgrade leads to returns to. The
  // pane's page already draws its four variants, so it is a screen beside it.
  {
    path: "product/settings/project/public",
    family: "settings",
    screen: "project",
    name: "public",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/project/no-builds",
    family: "settings",
    screen: "project",
    name: "no-builds",
    states: ["default"],
  },
  // The Automatic builds switch's own write. The pane's page already draws
  // its four variants, so the write is a screen beside it.
  {
    path: "product/settings/project/builds-saving",
    family: "settings",
    screen: "project",
    name: "builds-saving",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  // The Branch builds switch's own write, a variant of the build switches'
  // writes, while Automatic builds stays live.
  {
    path: "product/settings/project/builds-saving/branch",
    family: "settings",
    screen: "project",
    name: "branch",
    parent: "product/settings/project/builds-saving",
    states: ["default"],
    pending: true,
  },
  // A project whose Automatic builds is off, where Branch builds waits
  // disabled. The pane's page already draws its four variants, so the state
  // is a screen beside it.
  {
    path: "product/settings/project/builds-off",
    family: "settings",
    screen: "project",
    name: "builds-off",
    sibling: true,
    states: ["default"],
  },
  // The pane asked for by its address while the settings scope loads. The
  // pane's page already draws its four variants, so the wait is a screen
  // beside it, and its controls wait as placeholders.
  {
    path: "product/settings/project/scope-loading",
    family: "settings",
    screen: "project",
    name: "scope-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "product/settings/project-keys/create/copy",
    family: "settings",
    screen: "project-keys",
    name: "copy",
    parent: "product/settings/project-keys/create",
    states: ["default"],
    overlay: true,
  },
  // The keys as a member or a reviewer reads them, with no control: only a
  // project admin makes or revokes a key. That reader's pane with no key is a
  // drawing of its own, so the reading is a screen beside the pane, with the
  // empty pane as its variant.
  {
    path: "product/settings/project-keys/member",
    family: "settings",
    screen: "project-keys",
    name: "member",
    states: ["default"],
  },
  {
    path: "product/settings/project-keys/member/empty",
    family: "settings",
    screen: "project-keys",
    name: "empty",
    parent: "product/settings/project-keys/member",
    states: ["default"],
  },
  {
    path: "product/settings/project-keys/revoke",
    family: "settings",
    screen: "project-keys",
    name: "revoke",
    states: ["default", "loading"],
    overlay: true,
  },
  {
    path: "product/settings/project-keys/revoke/menu",
    family: "settings",
    screen: "project-keys",
    name: "menu",
    parent: "product/settings/project-keys/revoke",
    states: ["default"],
    overlay: true,
  },
  // The Delete project pane asked for by its address while the settings
  // scope loads: the pane's fifth drawing, beside its four states.
  {
    path: "product/settings/danger/scope-loading",
    family: "settings",
    screen: "danger",
    name: "scope-loading",
    states: ["default"],
    pending: true,
  },
] as const satisfies readonly ProductSituation[];
