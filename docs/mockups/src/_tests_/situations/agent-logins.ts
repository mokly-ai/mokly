import type { ProductSituation } from "../product-situation";

/**
 * The model logins of the settings dialog and the agent pool in Billing: a
 * Connect modal over each Agents pane, with the kinds of login that the pane
 * offers as its variants, the Billing pane of a Team workspace on overage,
 * and Save limit's write. Every other Billing drawing draws the pool under
 * its plan.
 */
export const agentLoginSituations = [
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
    path: "product/settings/agents/connect/chatgpt",
    family: "settings",
    screen: "agents",
    name: "chatgpt",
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
  // Team past its Mokly credits for the month, which no state of the
  // Billing pane draws: a screen beside the pane.
  {
    path: "product/settings/billing/overage",
    family: "settings",
    screen: "billing",
    name: "overage",
    sibling: true,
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
