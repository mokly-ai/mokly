import type { ProductSituation } from "../product-situation";

/**
 * The people who have the project open, beside the standalone viewer: two
 * people, with many people, following and a reconnect as its states, and the
 * menu that a person's avatar opens, with the list of people and the menu
 * that a row of the list opens in the list's place as its states.
 */
export const viewerPresenceSituations = [
  {
    path: "product/viewer/standalone/presence",
    family: "viewer",
    screen: "standalone",
    name: "presence",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/presence/many",
    family: "viewer",
    screen: "standalone",
    name: "many",
    parent: "product/viewer/standalone/presence",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/presence/following",
    family: "viewer",
    screen: "standalone",
    name: "following",
    parent: "product/viewer/standalone/presence",
    states: ["default"],
  },
  // While the live channel reconnects, the people wait, and their controls
  // are drawn disabled.
  {
    path: "product/viewer/standalone/presence/reconnecting",
    family: "viewer",
    screen: "standalone",
    name: "reconnecting",
    parent: "product/viewer/standalone/presence",
    states: ["default"],
    pending: true,
  },
  {
    path: "product/viewer/standalone/person-menu",
    family: "viewer",
    screen: "standalone",
    name: "person-menu",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/person-menu/people",
    family: "viewer",
    screen: "standalone",
    name: "people",
    parent: "product/viewer/standalone/person-menu",
    states: ["default"],
  },
  {
    path: "product/viewer/standalone/person-menu/from-list",
    family: "viewer",
    screen: "standalone",
    name: "from-list",
    parent: "product/viewer/standalone/person-menu",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
