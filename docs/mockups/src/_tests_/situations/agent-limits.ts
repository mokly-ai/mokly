import type { ProductSituation } from "../product-situation";

/**
 * The limits of the agents panel: the Team card of a private project on
 * Free, and the credit notices of a branch whose turns run on Mokly
 * credits. The spent Free minutes, the spent Team minutes and the spent
 * overage limit are screens of the credits folder, each with the notice of a
 * member who is not an owner as its variant.
 */
export const agentLimitSituations = [
  {
    path: "app/viewer/branch/agent/plan",
    family: "viewer",
    screen: "branch",
    name: "plan",
    parent: "app/viewer/branch/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/plan/reader",
    family: "viewer",
    screen: "branch",
    name: "reader",
    parent: "app/viewer/branch/agent/plan",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/credits",
    family: "viewer",
    screen: "branch",
    name: "credits",
    parent: "app/viewer/branch/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/credits/low",
    family: "viewer",
    screen: "branch",
    name: "low",
    parent: "app/viewer/branch/agent/credits",
    states: ["default"],
  },
  // The Free notice is the owner's, and the member who is not an owner reads
  // it beside: a screen in the credits folder with its reader variant.
  {
    path: "app/viewer/branch/agent/credits/spent",
    family: "viewer",
    screen: "branch",
    name: "spent",
    parent: "app/viewer/branch/agent/credits",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/credits/spent/reader",
    family: "viewer",
    screen: "branch",
    name: "reader",
    parent: "app/viewer/branch/agent/credits/spent",
    states: ["default"],
  },
  // The Team notice names the day on which the billing period renews, and an
  // owner gets Open billing: a screen beside the Free notice, with the
  // notice of a member who is not an owner as its variant.
  {
    path: "app/viewer/branch/agent/credits/team-spent",
    family: "viewer",
    screen: "branch",
    name: "team-spent",
    parent: "app/viewer/branch/agent/credits",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/credits/team-spent/reader",
    family: "viewer",
    screen: "branch",
    name: "reader",
    parent: "app/viewer/branch/agent/credits/team-spent",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/credits/overage",
    family: "viewer",
    screen: "branch",
    name: "overage",
    parent: "app/viewer/branch/agent/credits",
    states: ["default"],
  },
  // After a turn on Mokly credits, the line says that the Mokly credits are
  // used up, over the composer, before a message meets the refusal.
  {
    path: "app/viewer/branch/agent/credits/used-up",
    family: "viewer",
    screen: "branch",
    name: "used-up",
    parent: "app/viewer/branch/agent/credits",
    states: ["default"],
  },
  // An owner gets Open billing at the limit, and a member who is not an
  // owner reads the notice beside: a screen with its reader variant.
  {
    path: "app/viewer/branch/agent/credits/limit",
    family: "viewer",
    screen: "branch",
    name: "limit",
    parent: "app/viewer/branch/agent/credits",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/credits/limit/reader",
    family: "viewer",
    screen: "branch",
    name: "reader",
    parent: "app/viewer/branch/agent/credits/limit",
    states: ["default"],
  },
  {
    path: "app/viewer/branch/agent/credits/trial",
    family: "viewer",
    screen: "branch",
    name: "trial",
    parent: "app/viewer/branch/agent/credits",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
