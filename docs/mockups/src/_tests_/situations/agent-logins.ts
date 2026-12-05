import type { ProductSituation } from "../product-situation";

/**
 * The model logins of the settings dialog and the agent pool in Billing: a
 * refused login in each Agents pane, a Connect modal for Claude over each
 * pane, with the kinds of login that the pane offers as its variants, the
 * workspace's logins read by a member, also refused, the Billing pane of a
 * Team workspace on overage and at its limit, and Save limit's write. Every
 * other Billing drawing draws the pool under its plan.
 */
export const agentLoginSituations = [
  // A login that the provider refused, which turns skip: the one more
  // drawing that each pane's three states leave room for, so it is the
  // pane's fourth variant.
  {
    path: "product/settings/agents/refused",
    family: "settings",
    screen: "agents",
    name: "refused",
    states: ["default"],
  },
  {
    path: "product/settings/workspace-agents/refused",
    family: "settings",
    screen: "workspace-agents",
    name: "refused",
    states: ["default"],
  },
  {
    path: "product/settings/agents/connect",
    family: "settings",
    screen: "agents",
    name: "connect",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/agents/connect/api-key",
    family: "settings",
    screen: "agents",
    name: "api-key",
    parent: "product/settings/agents/connect",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/agents/connect/endpoint",
    family: "settings",
    screen: "agents",
    name: "endpoint",
    parent: "product/settings/agents/connect",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/workspace-agents/connect",
    family: "settings",
    screen: "workspace-agents",
    name: "connect",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/workspace-agents/connect/endpoint",
    family: "settings",
    screen: "workspace-agents",
    name: "endpoint",
    parent: "product/settings/workspace-agents/connect",
    states: ["default"],
    overlay: true,
  },
  // The workspace's logins read by a member or a reviewer, with no
  // credential action: a screen beside the pane, as GitHub's member drawing,
  // with the workspace's refused login as its variant.
  {
    path: "product/settings/workspace-agents/member",
    family: "settings",
    screen: "workspace-agents",
    name: "member",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/workspace-agents/member/refused",
    family: "settings",
    screen: "workspace-agents",
    name: "refused",
    parent: "product/settings/workspace-agents/member",
    states: ["default"],
  },
  // Team past its Mokly credits for the month, which no state of the
  // Billing pane draws: a screen beside the pane, with the overage at the
  // limit as its variant.
  {
    path: "product/settings/billing/overage",
    family: "settings",
    screen: "billing",
    name: "overage",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/billing/overage/limit",
    family: "settings",
    screen: "billing",
    name: "limit",
    parent: "product/settings/billing/overage",
    states: ["default"],
  },
  // Save limit's write while it runs, whose field waits disabled, and the
  // write refused while Mokly was busy.
  {
    path: "product/settings/billing/limit-saving",
    family: "settings",
    screen: "billing",
    name: "limit-saving",
    sibling: true,
    states: ["default"],
    pending: true,
  },
  {
    path: "product/settings/billing/limit-refused",
    family: "settings",
    screen: "billing",
    name: "limit-refused",
    sibling: true,
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
