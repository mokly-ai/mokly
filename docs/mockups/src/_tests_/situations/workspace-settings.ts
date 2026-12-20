import { productStates } from "../product-families";
import type { ProductSituation } from "../product-situation";

export const workspaceSettingsSituations = [
  // The Account pane asked for by its address while the settings scope
  // loads, and while the session loads before it, and Connect GitHub's write.
  // The pane's three states leave room for one more drawing only, so each is
  // a screen beside it.
  {
    path: "settings/account/scope-loading",
    family: "settings",
    screen: "account",
    name: "scope-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/account/session-loading",
    family: "settings",
    screen: "account",
    name: "session-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/account/github-connecting",
    family: "settings",
    screen: "account",
    name: "github-connecting",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  // The account pane in the desktop app's window, whose Connect GitHub opens
  // the web: the one more drawing the pane's states leave room for, so it is
  // the pane's fourth variant.
  {
    path: "settings/account/desktop",
    family: "settings",
    screen: "account",
    name: "desktop",
    states: ["default"],
  },
  // The Mac app's window has no title bar, so its buttons sit over the start of
  // the top bar. One drawing for each composition of a top bar shows the space
  // they take: the account header, the viewer bar and the settings frames.
  {
    path: "account/sign-in/mac-app",
    family: "account",
    screen: "sign-in",
    name: "mac-app",
    states: ["default"],
  },
  {
    path: "settings/sections/mac-app",
    family: "settings",
    screen: "sections",
    name: "mac-app",
    states: ["default"],
  },
  {
    path: "settings/workspace/suspended",
    family: "settings",
    screen: "workspace",
    name: "suspended",
    states: ["default"],
  },
  {
    path: "settings/workspace/absent",
    family: "settings",
    screen: "workspace",
    name: "absent",
    states: ["default"],
  },
  {
    path: "settings/workspace/accounts-loading",
    family: "settings",
    screen: "workspace",
    name: "accounts-loading",
    states: ["default"],
  },
  {
    path: "settings/workspace/accounts-unreadable",
    family: "settings",
    screen: "workspace",
    name: "accounts-unreadable",
    states: ["default"],
  },
  {
    path: "settings/workspace/plan",
    family: "settings",
    screen: "workspace",
    name: "plan",
    states: ["default"],
  },
  {
    path: "settings/workspace/plan-member",
    family: "settings",
    screen: "workspace",
    name: "plan-member",
    states: ["default"],
  },
  // The Workspace pane asked for by its address while the settings scope
  // loads, and Save's write.
  {
    path: "settings/workspace/scope-loading",
    family: "settings",
    screen: "workspace",
    name: "scope-loading",
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/workspace/saving",
    family: "settings",
    screen: "workspace",
    name: "saving",
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/workspace/slug",
    family: "settings",
    screen: "workspace",
    name: "slug",
    states: productStates,
  },
  {
    path: "settings/github/suspended",
    family: "settings",
    screen: "github",
    name: "suspended",
    sibling: true,
    states: ["default"],
  },
  {
    path: "settings/github/member",
    family: "settings",
    screen: "github",
    name: "member",
    sibling: true,
    states: ["default"],
  },
  {
    path: "settings/github/menu",
    family: "settings",
    screen: "github",
    name: "menu",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  // The GitHub accounts pane in the desktop app's window, whose Add GitHub
  // account opens the web. The pane's other single drawings are declared
  // siblings, so this one is its fourth variant.
  {
    path: "settings/github/desktop",
    family: "settings",
    screen: "github",
    name: "desktop",
    states: ["default"],
  },
  {
    path: "settings/github/remove",
    family: "settings",
    screen: "github",
    name: "remove",
    states: ["default", "loading"],
    overlay: true,
  },
  // Add GitHub account's write, which leaves for GitHub, a screen beside the
  // pane like its other single drawings.
  {
    path: "settings/github/adding",
    family: "settings",
    screen: "github",
    name: "adding",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "settings/workspace/slug-recovery",
    family: "settings",
    screen: "workspace",
    name: "recovery",
    parent: "settings/workspace/slug",
    states: ["default", "error"],
  },
] as const satisfies readonly ProductSituation[];
