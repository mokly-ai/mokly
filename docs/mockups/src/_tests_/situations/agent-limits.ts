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
    path: "viewer/standalone/agent/plan",
    family: "viewer",
    screen: "standalone",
    name: "plan",
    parent: "viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/plan/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    parent: "viewer/standalone/agent/plan",
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/credits",
    family: "viewer",
    screen: "standalone",
    name: "credits",
    parent: "viewer/standalone/agent",
    sibling: true,
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/credits/low",
    family: "viewer",
    screen: "standalone",
    name: "low",
    parent: "viewer/standalone/agent/credits",
    states: ["default"],
  },
  // The Free notice is the owner's, and the member who is not an owner reads
  // it beside: a screen in the credits folder with its reader variant.
  {
    path: "viewer/standalone/agent/credits/spent",
    family: "viewer",
    screen: "standalone",
    name: "spent",
    parent: "viewer/standalone/agent/credits",
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/credits/spent/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    parent: "viewer/standalone/agent/credits/spent",
    states: ["default"],
  },
  // The Team notice names the day on which the billing period renews, and an
  // owner gets Open billing: a screen beside the Free notice, with the
  // notice of a member who is not an owner as its variant.
  {
    path: "viewer/standalone/agent/credits/team-spent",
    family: "viewer",
    screen: "standalone",
    name: "team-spent",
    parent: "viewer/standalone/agent/credits",
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/credits/team-spent/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    parent: "viewer/standalone/agent/credits/team-spent",
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/credits/overage",
    family: "viewer",
    screen: "standalone",
    name: "overage",
    parent: "viewer/standalone/agent/credits",
    states: ["default"],
  },
  // After a turn on Mokly credits, the line says that the Mokly credits are
  // used up, over the composer, before a message meets the refusal.
  {
    path: "viewer/standalone/agent/credits/used-up",
    family: "viewer",
    screen: "standalone",
    name: "used-up",
    parent: "viewer/standalone/agent/credits",
    states: ["default"],
  },
  // An owner gets Open billing at the limit, and a member who is not an
  // owner reads the notice beside: a screen with its reader variant.
  {
    path: "viewer/standalone/agent/credits/limit",
    family: "viewer",
    screen: "standalone",
    name: "limit",
    parent: "viewer/standalone/agent/credits",
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/credits/limit/reader",
    family: "viewer",
    screen: "standalone",
    name: "reader",
    parent: "viewer/standalone/agent/credits/limit",
    states: ["default"],
  },
  {
    path: "viewer/standalone/agent/credits/trial",
    family: "viewer",
    screen: "standalone",
    name: "trial",
    parent: "viewer/standalone/agent/credits",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
