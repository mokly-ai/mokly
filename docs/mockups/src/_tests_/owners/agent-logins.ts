import { shared } from "../app-regions";
import type { Owner } from "../app-regions";

import { ownerOnTeam } from "./billing";

/**
 * The application files that draw the Agents panes. Both panes draw their
 * logins through `agents-pane.tsx`, which writes the read's wait, its failure
 * and the notice of a deployment without the login key, and Claude's row
 * through `agents-rows.tsx`, which writes Connect and Replace. The pane of the
 * workspace, `workspace-agents-pane.tsx`, gives its own scope and line, and
 * writes no label of its own. The Connect modal is `agents-connect.tsx`, with
 * the kinds of login named in `api/labels.ts`, and its refused write's way
 * back is the settings writes' own. Remove's question is a modal that both
 * panes open, in its own file, as GitHub's Remove has one. A drawing that
 * draws labels names only the files that write them, as the members' write
 * drawings do. The Billing pane on overage and Save limit's write answer to
 * the file that draws the plans and to the limit's form, as every Billing
 * drawing of an owner's pool on Team does. The refused write's way back is
 * the settings writes' own.
 */
const panes = {
  region: "pane",
  files: [
    "settings/panes/agents-pane.tsx",
    "settings/panes/agents-rows.tsx",
    ...shared,
  ],
} as const;
const refused = {
  region: "pane",
  files: ["settings/panes/agents-rows.tsx"],
} as const;
const unavailable = {
  region: "pane",
  files: ["settings/panes/agents-pane.tsx"],
} as const;
const connect = {
  region: "pane",
  files: [
    "settings/panes/agents-rows.tsx",
    "settings/panes/agents-connect.tsx",
    "api/labels.ts",
  ],
} as const;
const remove = {
  region: "pane",
  files: ["settings/panes/agents-remove.tsx"],
} as const;
// A member's drawings draw no control, so they are compared by what they say.
const member = {
  region: "pane",
  files: [
    "settings/panes/workspace-agents-pane.tsx",
    "settings/panes/agents-pane.tsx",
    "settings/panes/agents-rows.tsx",
  ],
} as const;

export const agentLoginOwners = {
  "app/settings/agents": panes,
  "app/settings/agents/refused": refused,
  "app/settings/agents/unavailable": unavailable,
  "app/settings/agents/connect": {
    region: "pane",
    files: [...connect.files, "settings/write.ts"],
  },
  "app/settings/agents/connect/api-key": connect,
  "app/settings/agents/connect/endpoint": connect,
  "app/settings/agents/remove": remove,
  "app/settings/workspace-agents": panes,
  "app/settings/workspace-agents/refused": refused,
  "app/settings/workspace-agents/unavailable": unavailable,
  "app/settings/workspace-agents/connect": connect,
  "app/settings/workspace-agents/connect/endpoint": connect,
  "app/settings/workspace-agents/remove": remove,
  "app/settings/workspace-agents/member": member,
  "app/settings/workspace-agents/member/refused": member,
  "app/settings/billing/overage": ownerOnTeam,
  "app/settings/billing/overage/limit": ownerOnTeam,
  "app/settings/billing/limit-saving": ownerOnTeam,
  "app/settings/billing/limit-refused": {
    region: "pane",
    files: ["settings/panes/billing-plans.tsx", "settings/write.ts"],
  },
} as const satisfies Record<string, Owner>;
