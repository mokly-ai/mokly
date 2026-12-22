import type { ProductSituation } from "../product-situation";

export const viewerPanelSituations = [
  {
    path: "app/viewer/menus/switcher/no-branches",
    family: "viewer",
    screen: "menus/switcher",
    name: "no-branches",
    states: ["default"],
  },
  {
    path: "app/viewer/menus/history/older",
    family: "viewer",
    screen: "menus/history",
    name: "older",
    states: ["default"],
  },
  {
    path: "app/viewer/menus/share/catalogue",
    family: "viewer",
    screen: "menus/share",
    name: "catalogue",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
