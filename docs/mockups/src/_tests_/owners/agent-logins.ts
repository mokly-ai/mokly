import type { Owner } from "../app-regions";

/**
 * The application files that will draw the Agents panes. Until each exists,
 * its drawings wait for it, so the label comparison skips them. Remove's
 * question is a modal that both panes open, which waits for its own file, as
 * GitHub's Remove has one. The Billing pane on overage and Save limit's write
 * answer to the file that draws the plans, as every Billing drawing of the
 * pool does, with allowances for the labels it lacks. The refused write's way
 * back is the settings writes' own.
 */
const personal = {
  region: "pane",
  pending: "settings/panes/agents-pane.tsx",
} as const;
const workspace = {
  region: "pane",
  pending: "settings/panes/workspace-agents-pane.tsx",
} as const;
const remove = {
  region: "pane",
  pending: "settings/panes/agents-remove.tsx",
} as const;

export const agentLoginOwners = {
  "product/settings/agents": personal,
  "product/settings/agents/refused": personal,
  "product/settings/agents/unavailable": personal,
  "product/settings/agents/connect": personal,
  "product/settings/agents/connect/api-key": personal,
  "product/settings/agents/connect/endpoint": personal,
  "product/settings/agents/remove": remove,
  "product/settings/workspace-agents": workspace,
  "product/settings/workspace-agents/refused": workspace,
  "product/settings/workspace-agents/unavailable": workspace,
  "product/settings/workspace-agents/connect": workspace,
  "product/settings/workspace-agents/connect/endpoint": workspace,
  "product/settings/workspace-agents/remove": remove,
  "product/settings/workspace-agents/member": workspace,
  "product/settings/workspace-agents/member/refused": workspace,
  "product/settings/billing/overage": {
    region: "pane",
    files: ["settings/panes/billing-plans.tsx"],
  },
  "product/settings/billing/overage/limit": {
    region: "pane",
    files: ["settings/panes/billing-plans.tsx"],
  },
  "product/settings/billing/limit-saving": {
    region: "pane",
    files: ["settings/panes/billing-plans.tsx"],
  },
  "product/settings/billing/limit-refused": {
    region: "pane",
    files: ["settings/panes/billing-plans.tsx", "settings/write.ts"],
  },
} as const satisfies Record<string, Owner>;
