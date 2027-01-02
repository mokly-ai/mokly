import { productStates } from "../product-families";
import type { ProductSituation } from "../product-situation";

export const workspaceSettingsSituations = [
  // The Account pane asked for by its address while the settings scope
  // loads, and while the session loads before it, and Connect GitHub's write.
  // The pane's three states leave room for one more drawing only, so each is
  // a screen beside it.
  {
    path: "app/settings/account/scope-loading",
    family: "settings",
    screen: "account",
    name: "scope-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "app/settings/account/session-loading",
    family: "settings",
    screen: "account",
    name: "session-loading",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "app/settings/account/github-connecting",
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
    path: "app/settings/account/desktop",
    family: "settings",
    screen: "account",
    name: "desktop",
    states: ["default"],
  },
  // The Mac app's window has no title bar, so its buttons sit over the start of
  // the top bar. One drawing for each composition of a top bar shows the space
  // they take: the account header, the viewer bar and the settings frames.
  {
    path: "app/account/sign-in/mac-app",
    family: "account",
    screen: "sign-in",
    name: "mac-app",
    states: ["default"],
  },
  {
    path: "app/settings/sections/mac-app",
    family: "settings",
    screen: "sections",
    name: "mac-app",
    states: ["default"],
  },
  // The index of a guest of one project, who belongs to no workspace. The
  // index has its four variants, so this drawing is a screen beside it.
  {
    path: "app/settings/sections/guest",
    family: "settings",
    screen: "sections",
    name: "guest",
    sibling: true,
    states: ["default"],
  },
  {
    path: "app/settings/workspace/suspended",
    family: "settings",
    screen: "workspace",
    name: "suspended",
    states: ["default"],
  },
  {
    path: "app/settings/workspace/absent",
    family: "settings",
    screen: "workspace",
    name: "absent",
    states: ["default"],
  },
  {
    path: "app/settings/workspace/accounts-loading",
    family: "settings",
    screen: "workspace",
    name: "accounts-loading",
    states: ["default"],
  },
  {
    path: "app/settings/workspace/accounts-unreadable",
    family: "settings",
    screen: "workspace",
    name: "accounts-unreadable",
    states: ["default"],
  },
  {
    path: "app/settings/workspace/plan",
    family: "settings",
    screen: "workspace",
    name: "plan",
    states: ["default"],
  },
  {
    path: "app/settings/workspace/plan-member",
    family: "settings",
    screen: "workspace",
    name: "plan-member",
    states: ["default"],
  },
  // The Workspace pane read by a reviewer, with its own empty pane as its
  // variant.
  {
    path: "app/settings/workspace/reviewer",
    family: "settings",
    screen: "workspace",
    name: "reviewer",
    states: ["default"],
  },
  {
    path: "app/settings/workspace/reviewer/empty",
    family: "settings",
    screen: "workspace",
    name: "empty",
    parent: "app/settings/workspace/reviewer",
    states: ["default"],
  },
  // The Workspace pane asked for by its address while the settings scope
  // loads, and Save's write.
  {
    path: "app/settings/workspace/scope-loading",
    family: "settings",
    screen: "workspace",
    name: "scope-loading",
    states: ["default"],
    pending: true,
  },
  {
    path: "app/settings/workspace/saving",
    family: "settings",
    screen: "workspace",
    name: "saving",
    states: ["default"],
    pending: true,
  },
  {
    path: "app/settings/workspace/slug",
    family: "settings",
    screen: "workspace",
    name: "slug",
    states: productStates,
  },
  {
    path: "app/settings/github/suspended",
    family: "settings",
    screen: "github",
    name: "suspended",
    sibling: true,
    states: ["default"],
  },
  {
    path: "app/settings/github/member",
    family: "settings",
    screen: "github",
    name: "member",
    sibling: true,
    states: ["default"],
  },
  {
    path: "app/settings/github/menu",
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
    path: "app/settings/github/desktop",
    family: "settings",
    screen: "github",
    name: "desktop",
    states: ["default"],
  },
  {
    path: "app/settings/github/remove",
    family: "settings",
    screen: "github",
    name: "remove",
    states: ["default", "loading"],
    overlay: true,
  },
  // Add GitHub account's write, which leaves for GitHub, a screen beside the
  // pane like its other single drawings.
  {
    path: "app/settings/github/adding",
    family: "settings",
    screen: "github",
    name: "adding",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "app/settings/workspace/slug-recovery",
    family: "settings",
    screen: "workspace",
    name: "recovery",
    parent: "app/settings/workspace/slug",
    states: ["default", "error"],
  },
] as const satisfies readonly ProductSituation[];
