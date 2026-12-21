import type { ProductSituation } from "../product-situation";

export const publishingSituations = [
  {
    path: "app/viewer/branch/publish",
    family: "viewer",
    screen: "branch",
    name: "publish",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/publish/pull-request",
    family: "viewer",
    screen: "branch",
    name: "pull-request",
    parent: "app/viewer/branch/publish",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/publish/reader",
    family: "viewer",
    screen: "branch",
    name: "reader",
    parent: "app/viewer/branch/publish",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/publish/publishing",
    family: "viewer",
    screen: "branch",
    name: "publishing",
    parent: "app/viewer/branch/publish",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/publish/reader-pull-request",
    family: "viewer",
    screen: "branch",
    name: "reader-pull-request",
    parent: "app/viewer/branch/publish",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/publish-refused",
    family: "viewer",
    screen: "branch",
    name: "publish-refused",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/publish-refused/pull-request",
    family: "viewer",
    screen: "branch",
    name: "pull-request",
    parent: "app/viewer/branch/publish-refused",
    states: ["default"],
  },
  // Publish this branch while its build request runs, a screen beside the
  // publishing card, which already draws four variants.
  {
    path: "app/viewer/branch/publish-busy",
    family: "viewer",
    screen: "branch",
    name: "publish-busy",
    states: ["default"],
    pending: true,
  },
  {
    path: "app/viewer/branch/mac-app",
    family: "viewer",
    screen: "branch",
    name: "mac-app",
    states: ["default"],
  },
  {
    path: "app/viewer/pull-request/publishing",
    family: "viewer",
    screen: "pull-request",
    name: "publishing",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
