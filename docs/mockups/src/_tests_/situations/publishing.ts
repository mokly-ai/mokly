import type { ProductSituation } from "../product-situation";

export const publishingSituations = [
  // The view sandbox of a reference with nothing ready: its live screens,
  // its start, and each refusal or failure of its start.
  {
    path: "product/viewer/standalone/live",
    family: "viewer",
    screen: "standalone",
    name: "live",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/live/starting",
    family: "viewer",
    screen: "standalone",
    name: "starting",
    parent: "product/viewer/standalone/live",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/live/minutes",
    family: "viewer",
    screen: "standalone",
    name: "minutes",
    parent: "product/viewer/standalone/live",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/live/repository",
    family: "viewer",
    screen: "standalone",
    name: "repository",
    parent: "product/viewer/standalone/live",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/live/failed",
    family: "viewer",
    screen: "standalone",
    name: "failed",
    parent: "product/viewer/standalone/live",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/mac-app",
    family: "viewer",
    screen: "standalone",
    name: "mac-app",
    states: ["default"],
  },
  {
    path: "product/viewer/pull-request/live",
    family: "viewer",
    screen: "pull-request",
    name: "live",
    states: ["default"],
  },
  {
    path: "product/viewer/pull-request/live/starting",
    family: "viewer",
    screen: "pull-request",
    name: "starting",
    parent: "product/viewer/pull-request/live",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
