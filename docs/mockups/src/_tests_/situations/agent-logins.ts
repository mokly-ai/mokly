import type { ProductSituation } from "../product-situation";

/**
 * The model logins of the settings dialog and the agent pool in Billing: a
 * refused login in each Agents pane, a Connect modal for Claude over each
 * pane, with the kinds of login that the pane offers as its variants and
 * Connect's write over the member's pane, Remove's question over each pane
 * with its write, Codex's Connect, Remove and refused login over each pane, each pane on a deployment without the key that seals
 * logins, the workspace's logins read by a member, also refused, the Billing
 * pane of a Team workspace on overage and at its limit, and Save limit's
 * write. Every other Billing drawing draws the pool under its plan.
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
  // The member's Connect modal, with Connect's write in flight and refused
  // as its states, as the token create modal draws its own. Both panes open
  // the same modal, so its write is drawn once.
  {
    path: "product/settings/agents/connect",
    family: "settings",
    screen: "agents",
    name: "connect",
    states: ["default", "loading", "error"],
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
  // Remove's question over each pane's login, with its write in flight, as
  // GitHub's Remove draws its own: a screen beside each pane.
  {
    path: "product/settings/agents/remove",
    family: "settings",
    screen: "agents",
    name: "remove",
    states: ["default", "loading"],
    overlay: true,
  },
  {
    path: "product/settings/workspace-agents/remove",
    family: "settings",
    screen: "workspace-agents",
    name: "remove",
    states: ["default", "loading"],
    overlay: true,
  },
  // Codex's row where its words or its kinds differ from Claude's: Connect
  // Codex over each pane, on an API key with an own endpoint as its variant,
  // Remove's question that names Codex, and the pane with its Codex login
  // refused. Each pane's page already draws its four variants, so each is a
  // screen beside the pane. Connect's and Remove's writes are the same for
  // every agent, so the Claude drawings draw them.
  {
    path: "product/settings/agents/connect-codex",
    family: "settings",
    screen: "agents",
    name: "connect-codex",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/agents/connect-codex/endpoint",
    family: "settings",
    screen: "agents",
    name: "endpoint",
    parent: "product/settings/agents/connect-codex",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/agents/remove-codex",
    family: "settings",
    screen: "agents",
    name: "remove-codex",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/agents/refused-codex",
    family: "settings",
    screen: "agents",
    name: "refused-codex",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/workspace-agents/connect-codex",
    family: "settings",
    screen: "workspace-agents",
    name: "connect-codex",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/workspace-agents/connect-codex/endpoint",
    family: "settings",
    screen: "workspace-agents",
    name: "endpoint",
    parent: "product/settings/workspace-agents/connect-codex",
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/workspace-agents/remove-codex",
    family: "settings",
    screen: "workspace-agents",
    name: "remove-codex",
    sibling: true,
    states: ["default"],
    overlay: true,
  },
  {
    path: "product/settings/workspace-agents/refused-codex",
    family: "settings",
    screen: "workspace-agents",
    name: "refused-codex",
    sibling: true,
    states: ["default"],
  },
  // Each pane on a deployment without the key that seals logins. Each pane's
  // page already draws its four variants, so it is a screen beside the pane.
  {
    path: "product/settings/agents/unavailable",
    family: "settings",
    screen: "agents",
    name: "unavailable",
    sibling: true,
    states: ["default"],
  },
  {
    path: "product/settings/workspace-agents/unavailable",
    family: "settings",
    screen: "workspace-agents",
    name: "unavailable",
    sibling: true,
    states: ["default"],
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
