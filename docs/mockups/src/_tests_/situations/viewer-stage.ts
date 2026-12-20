import type { ProductSituation } from "../product-situation";

export const viewerStageSituations = [
  {
    path: "viewer/standalone/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    states: ["default"],
  },
  {
    path: "viewer/standalone/version",
    family: "viewer",
    screen: "standalone",
    name: "version",
    states: ["default"],
  },
  {
    path: "viewer/standalone/unreadable",
    family: "viewer",
    screen: "standalone",
    name: "unreadable",
    states: ["default"],
  },
  {
    path: "viewer/standalone/account",
    family: "viewer",
    screen: "standalone",
    name: "account",
    states: ["default"],
  },
  // The account menu open under the avatar, and More open in its place on a
  // narrow bar and on a phone.
  {
    path: "viewer/standalone/account-menu",
    family: "viewer",
    screen: "standalone",
    name: "account-menu",
    states: ["default"],
  },
  // The settings dialog over the viewer, on the Members pane that its rail
  // opens.
  {
    path: "viewer/standalone/settings",
    family: "viewer",
    screen: "standalone",
    name: "settings",
    states: ["default"],
  },
  {
    path: "viewer/standalone/failed",
    family: "viewer",
    screen: "standalone",
    name: "failed",
    states: ["default"],
  },
  {
    path: "viewer/standalone/latest",
    family: "viewer",
    screen: "standalone",
    name: "latest",
    states: ["default"],
  },
  {
    path: "viewer/standalone/plan",
    family: "viewer",
    screen: "standalone",
    name: "plan",
    states: ["default"],
  },
  {
    path: "viewer/standalone/plan-reader",
    family: "viewer",
    screen: "standalone",
    name: "plan-reader",
    states: ["default"],
  },
  {
    path: "viewer/standalone/workspace-unreadable",
    family: "viewer",
    screen: "standalone",
    name: "workspace-unreadable",
    states: ["default"],
  },
  // The viewer's waits that are situations of their own: the route's project
  // read, whose bar's controls wait disabled, the read of a publication's
  // address, whose reference trigger waits as a placeholder, the workspace
  // read that decides the Team card, and a publication that CI still uploads.
  {
    path: "viewer/standalone/project-loading",
    family: "viewer",
    screen: "standalone",
    name: "project-loading",
    states: ["default"],
    pending: true,
  },
  {
    path: "viewer/standalone/publication-loading",
    family: "viewer",
    screen: "standalone",
    name: "publication-loading",
    states: ["default"],
  },
  {
    path: "viewer/standalone/plan-loading",
    family: "viewer",
    screen: "standalone",
    name: "plan-loading",
    states: ["default"],
  },
  {
    path: "viewer/standalone/uploading",
    family: "viewer",
    screen: "standalone",
    name: "uploading",
    states: ["default"],
  },
  {
    path: "viewer/standalone/catalogue",
    family: "viewer",
    screen: "standalone",
    name: "catalogue",
    states: ["default", "loading", "error"],
  },
] as const satisfies readonly ProductSituation[];
