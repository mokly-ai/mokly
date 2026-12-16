import type { ProductSituation } from "../product-situation";

/**
 * The Favourites section under Logins in the member's own Agents pane: a
 * screen beside the pane, because the pane's page holds four variants, with
 * no favourite as its state; Add a favourite's list open; five favourites,
 * where Add a favourite stays off; and a save that failed. A failed save of
 * the first favourite, a pick that added nothing, a row's open picker, a
 * favourite that the model menu hides and a removal that saves are screens
 * in its folder.
 */
export const agentFavouriteSituations = [
  {
    path: "product/settings/agents/favourites",
    family: "settings",
    screen: "agents",
    name: "favourites",
    sibling: true,
    states: ["default", "empty"],
  },
  {
    path: "product/settings/agents/favourites/add",
    family: "settings",
    screen: "agents",
    name: "add",
    parent: "product/settings/agents/favourites",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/agents/favourites/limit",
    family: "settings",
    screen: "agents",
    name: "limit",
    parent: "product/settings/agents/favourites",
    states: ["default"],
    gated: "Add a favourite",
  },
  {
    path: "product/settings/agents/favourites/failed",
    family: "settings",
    screen: "agents",
    name: "failed",
    parent: "product/settings/agents/favourites",
    states: ["default"],
  },
  {
    path: "product/settings/agents/favourites/failed-empty",
    family: "settings",
    screen: "agents",
    name: "failed-empty",
    parent: "product/settings/agents/favourites",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/agents/favourites/no-free-effort",
    family: "settings",
    screen: "agents",
    name: "no-free-effort",
    parent: "product/settings/agents/favourites",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/agents/favourites/picker",
    family: "settings",
    screen: "agents",
    name: "picker",
    parent: "product/settings/agents/favourites",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/agents/favourites/hidden",
    family: "settings",
    screen: "agents",
    name: "hidden",
    parent: "product/settings/agents/favourites",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/agents/favourites/saving",
    family: "settings",
    screen: "agents",
    name: "saving",
    parent: "product/settings/agents/favourites",
    sibling: true,
    states: ["default"],
    pending: true,
  },
] as const satisfies readonly ProductSituation[];
