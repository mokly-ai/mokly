import { productStates } from "../product-families";
import type { ProductSituation } from "../product-situation";

export const projectSettingsSituations = [
  {
    path: "settings/project/visibility",
    family: "settings",
    screen: "project",
    name: "visibility",
    states: ["default"],
    pending: true,
    overlay: true,
  },
  {
    path: "settings/project-keys/create",
    family: "settings",
    screen: "project-keys",
    name: "create",
    states: ["default", "loading", "error"],
    overlay: true,
  },
  {
    path: "settings/project-keys/create/reveal",
    family: "settings",
    screen: "project-keys",
    name: "reveal",
    parent: "settings/project-keys/create",
    states: ["default"],
    overlay: true,
  },
  {
    path: "settings/project/visibility/plan",
    family: "settings",
    screen: "project",
    name: "plan",
    parent: "settings/project/visibility",
    states: ["default"],
    overlay: true,
  },
  {
    path: "settings/project/visibility/plan-admin",
    family: "settings",
    screen: "project",
    name: "plan-admin",
    parent: "settings/project/visibility",
    states: ["default"],
    overlay: true,
  },
  // The visibility write in flight for a public project made private.
  {
    path: "settings/project/visibility/private",
    family: "settings",
    screen: "project",
    name: "private",
    parent: "settings/project/visibility",
    states: ["default"],
    pending: true,
    overlay: true,
  },
  {
    path: "settings/project/slug",
    family: "settings",
    screen: "project",
    name: "slug",
    states: productStates,
  },
  {
    path: "settings/project/slug/conflict",
    family: "settings",
    screen: "project",
    name: "conflict",
    parent: "settings/project/slug",
    states: ["default"],
  },
  // A public project at rest, which the compact way back of the Checkout
  // landing that the visibility question's Upgrade leads to returns to. The
  // pane's page already draws its four variants, so it is a screen beside it.
  {
    path: "settings/project/public",
    family: "settings",
    screen: "project",
    name: "public",
    sibling: true,
    states: ["default"],
  },
  {
    path: "settings/project/no-builds",
    family: "settings",
    screen: "project",
    name: "no-builds",
    states: ["default"],
  },
  // The Automatic builds switch's own write. The pane's page already draws
  // its four variants, so the write is a screen beside it.
  {
    path: "settings/project/builds-saving",
    family: "settings",
    screen: "project",
    name: "builds-saving",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  // The pane asked for by its address while the settings scope loads. The
  // pane's page already draws its four variants, so the wait is a screen
  // beside it, and its controls wait as placeholders.
  {
    path: "settings/project/scope-loading",
    family: "settings",
    screen: "project",
    name: "scope-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/project-keys/create/copy",
    family: "settings",
    screen: "project-keys",
    name: "copy",
    parent: "settings/project-keys/create",
    states: ["default"],
    overlay: true,
  },
  // The keys as a member or a reviewer reads them, with no control: only a
  // project admin makes or revokes a key. That reader's pane with no key is a
  // drawing of its own, so the reading is a screen beside the pane, with the
  // empty pane as its variant.
  {
    path: "settings/project-keys/member",
    family: "settings",
    screen: "project-keys",
    name: "member",
    states: ["default"],
  },
  {
    path: "settings/project-keys/member/empty",
    family: "settings",
    screen: "project-keys",
    name: "empty",
    parent: "settings/project-keys/member",
    states: ["default"],
  },
  {
    path: "settings/project-keys/revoke",
    family: "settings",
    screen: "project-keys",
    name: "revoke",
    states: ["default", "loading"],
    overlay: true,
  },
  {
    path: "settings/project-keys/revoke/menu",
    family: "settings",
    screen: "project-keys",
    name: "menu",
    parent: "settings/project-keys/revoke",
    states: ["default"],
    overlay: true,
  },
  // The Delete project pane asked for by its address while the settings
  // scope loads: the pane's fifth drawing, beside its four states.
  {
    path: "settings/danger/scope-loading",
    family: "settings",
    screen: "danger",
    name: "scope-loading",
    states: ["default"],
    pending: true,
  },
] as const satisfies readonly ProductSituation[];
