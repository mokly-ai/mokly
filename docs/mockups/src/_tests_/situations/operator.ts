import type { ProductSituation } from "../product-situation";

/**
 * The records the operator section's lists open. Each has its own empty,
 * loading and error states, so each is a screen beside its list, in the
 * list's folder. A record the API does not know, because it never existed or
 * was deleted, is a further drawing of each, its fourth variant. A list that
 * holds no record and no search, in a fresh environment, is a further drawing
 * of each list, its fourth variant.
 */
export const operatorSituations = [
  {
    path: "product/operator/users/none",
    family: "operator",
    screen: "users",
    name: "none",
    states: ["default"],
  },
  {
    path: "product/operator/workspaces/none",
    family: "operator",
    screen: "workspaces",
    name: "none",
    states: ["default"],
  },
  {
    path: "product/operator/users/detail",
    family: "operator",
    screen: "users",
    name: "detail",
    states: ["default", "empty", "loading", "error"],
  },
  {
    path: "product/operator/users/detail/not-found",
    family: "operator",
    screen: "users",
    name: "not-found",
    parent: "product/operator/users/detail",
    states: ["default"],
  },
  {
    path: "product/operator/workspaces/detail",
    family: "operator",
    screen: "workspaces",
    name: "detail",
    states: ["default", "empty", "loading", "error"],
  },
  {
    path: "product/operator/workspaces/detail/not-found",
    family: "operator",
    screen: "workspaces",
    name: "not-found",
    parent: "product/operator/workspaces/detail",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
