import type { ProductSituation } from "../product-situation";

/**
 * The model logins of the settings dialog and the agent pool in Billing. A
 * Connect modal over each Agents pane, with the kinds of login that the pane
 * offers as its variants, and the Billing pane with the pool under the plan:
 * Team in normal use, on overage, Free, and Team read by an admin.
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
  {
    path: "product/settings/billing/agents",
    family: "settings",
    screen: "billing",
    name: "agents",
    states: ["default"],
  },
  {
    path: "product/settings/billing/agents/overage",
    family: "settings",
    screen: "billing",
    name: "overage",
    parent: "product/settings/billing/agents",
    states: ["default"],
  },
  {
    path: "product/settings/billing/agents/free",
    family: "settings",
    screen: "billing",
    name: "free",
    parent: "product/settings/billing/agents",
    states: ["default"],
  },
  {
    path: "product/settings/billing/agents/admin",
    family: "settings",
    screen: "billing",
    name: "admin",
    parent: "product/settings/billing/agents",
    states: ["default"],
  },
] as const satisfies readonly ProductSituation[];
