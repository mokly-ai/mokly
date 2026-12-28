import type { ProductSituation } from "../product-situation";

export const viewerStageSituations = [
  {
    path: "app/viewer/branch/version",
    family: "viewer",
    screen: "branch",
    name: "version",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/unreadable",
    family: "viewer",
    screen: "branch",
    name: "unreadable",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/account",
    family: "viewer",
    screen: "branch",
    name: "account",
    states: ["default"],
  },
  // A public project's viewer for a reader who is not signed in.
  {
    path: "app/viewer/branch/signed-out",
    family: "viewer",
    screen: "branch",
    name: "signed-out",
    states: ["default"],
  },
  // The account menu open under the avatar, and More open in its place on a
  // narrow bar and on a phone.
  {
    path: "app/viewer/menus/account-menu",
    family: "viewer",
    screen: "branch",
    name: "account-menu",
    folder: "app/viewer/menus",
    states: ["default"],
  },
  // The status of the branch's cloud machine, open under the bar's cloud, and
  // at the start of More on a narrow bar and on a phone. Send waits for the
  // start.
  {
    path: "app/viewer/menus/cloud-machine",
    family: "viewer",
    screen: "branch",
    name: "cloud-machine",
    folder: "app/viewer/menus",
    states: ["default"],
  },
  {
    path: "app/viewer/menus/cloud-machine/starting",
    family: "viewer",
    screen: "branch",
    name: "starting",
    parent: "app/viewer/menus/cloud-machine",
    gated: "Send",
    states: ["default"],
  },
  {
    path: "app/viewer/menus/cloud-machine/paused",
    family: "viewer",
    screen: "branch",
    name: "paused",
    parent: "app/viewer/menus/cloud-machine",
    states: ["default"],
  },
  // The settings dialog over the viewer, on the Members pane that its rail
  // opens.
  {
    path: "app/viewer/branch/settings",
    family: "viewer",
    screen: "branch",
    name: "settings",
    states: ["default"],
  },
  // History under the pointer, with its key tooltip.
  {
    path: "app/viewer/branch/history-hint",
    family: "viewer",
    screen: "branch",
    name: "history-hint",
    states: ["default"],
  },
  // The key sheet that `?` opens over the viewer, with the cloud's own keys
  // in their own group.
  {
    path: "app/viewer/branch/keys",
    family: "viewer",
    screen: "branch",
    name: "keys",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/failed",
    family: "viewer",
    screen: "branch",
    name: "failed",
    states: ["default"],
  },
  // The operator's notice in its bar above the viewer.
  {
    path: "app/viewer/branch/notice",
    family: "viewer",
    screen: "branch",
    name: "notice",
    states: ["default"],
  },
  // The newest commit, ready, getting ready with and without a machine, and
  // after it could not get ready, and an address that pins an older commit.
  {
    path: "app/viewer/branch/notice/blue",
    family: "viewer",
    screen: "branch",
    name: "blue",
    parent: "app/viewer/branch/notice",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/notice/green",
    family: "viewer",
    screen: "branch",
    name: "green",
    parent: "app/viewer/branch/notice",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/notice/amber",
    family: "viewer",
    screen: "branch",
    name: "amber",
    parent: "app/viewer/branch/notice",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/notice/red",
    family: "viewer",
    screen: "branch",
    name: "red",
    parent: "app/viewer/branch/notice",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/latest",
    family: "viewer",
    screen: "branch",
    name: "latest",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/latest/waiting",
    family: "viewer",
    screen: "branch",
    name: "waiting",
    states: ["default"],
    parent: "app/viewer/branch/latest",
  },
  {
    path: "app/viewer/branch/latest/starting",
    family: "viewer",
    screen: "branch",
    name: "starting",
    states: ["default"],
    parent: "app/viewer/branch/latest",
  },
  {
    path: "app/viewer/branch/latest/failed",
    family: "viewer",
    screen: "branch",
    name: "failed",
    states: ["default"],
    parent: "app/viewer/branch/latest",
  },
  {
    path: "app/viewer/branch/latest/older",
    family: "viewer",
    screen: "branch",
    name: "older",
    states: ["default"],
    parent: "app/viewer/branch/latest",
  },
  // A prop edit on the stored screens, which starts their live screens, and
  // its live, failed and refused outcomes.
  {
    path: "app/viewer/branch/props",
    family: "viewer",
    screen: "branch",
    name: "props",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/props/live",
    family: "viewer",
    screen: "branch",
    name: "live",
    states: ["default"],
    parent: "app/viewer/branch/props",
  },
  {
    path: "app/viewer/branch/props/failed",
    family: "viewer",
    screen: "branch",
    name: "failed",
    states: ["default"],
    parent: "app/viewer/branch/props",
  },
  {
    path: "app/viewer/branch/props/no-minutes",
    family: "viewer",
    screen: "branch",
    name: "no-minutes",
    states: ["default"],
    parent: "app/viewer/branch/props",
  },
  {
    path: "app/viewer/branch/plan",
    family: "viewer",
    screen: "branch",
    name: "plan",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/plan-reader",
    family: "viewer",
    screen: "branch",
    name: "plan-reader",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/workspace-unreadable",
    family: "viewer",
    screen: "branch",
    name: "workspace-unreadable",
    states: ["default"],
  },
  // The viewer's waits that are situations of their own: the route's project
  // read, whose bar's controls wait disabled, the read of a publication's
  // address, whose reference trigger waits as a placeholder, the workspace
  // read that decides the Team card, and a publication that CI still uploads.
  {
    path: "app/viewer/loading/project",
    family: "viewer",
    screen: "branch",
    name: "project",
    folder: "app/viewer/loading",
    states: ["default"],
    pending: true,
  },
  {
    path: "app/viewer/loading/publication",
    family: "viewer",
    screen: "branch",
    name: "publication",
    folder: "app/viewer/loading",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/plan-loading",
    family: "viewer",
    screen: "branch",
    name: "plan-loading",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/uploading",
    family: "viewer",
    screen: "branch",
    name: "uploading",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/catalogue",
    family: "viewer",
    screen: "branch",
    name: "catalogue",
    states: ["default", "loading", "error"],
  },
] as const satisfies readonly ProductSituation[];
