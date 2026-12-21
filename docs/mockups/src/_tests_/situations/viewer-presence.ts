import type { ProductSituation } from "../product-situation";

/**
 * The people who have the project open, beside the standalone viewer: two
 * people, with many people, following and a reconnect as its states, and the
 * menu that a person's avatar opens, with the list of people and the menu
 * that a row of the list opens in the list's place as its states.
 */
export const viewerPresenceSituations = [
  {
    path: "app/viewer/presence/readers",
    family: "viewer",
    screen: "branch",
    name: "readers",
    folder: "app/viewer/presence",
    states: ["default"],
  },
  {
    path: "app/viewer/presence/readers/many",
    family: "viewer",
    screen: "branch",
    name: "many",
    parent: "app/viewer/presence/readers",
    states: ["default"],
  },
  {
    path: "app/viewer/presence/readers/following",
    family: "viewer",
    screen: "branch",
    name: "following",
    parent: "app/viewer/presence/readers",
    states: ["default"],
  },
  // While the live channel reconnects, the people wait, and their controls
  // are drawn disabled.
  {
    path: "app/viewer/presence/readers/reconnecting",
    family: "viewer",
    screen: "branch",
    name: "reconnecting",
    parent: "app/viewer/presence/readers",
    states: ["default"],
    pending: true,
  },
  {
    path: "app/viewer/menus/person-menu",
    family: "viewer",
    screen: "branch",
    name: "person-menu",
    folder: "app/viewer/menus",
    states: ["default"],
  },
  {
    path: "app/viewer/menus/person-menu/people",
    family: "viewer",
    screen: "branch",
    name: "people",
    parent: "app/viewer/menus/person-menu",
    states: ["default"],
  },
  {
    path: "app/viewer/menus/person-menu/from-list",
    family: "viewer",
    screen: "branch",
    name: "from-list",
    parent: "app/viewer/menus/person-menu",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
