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
  "settings/agents": panes,
  "settings/agents/refused": refused,
  "settings/agents/unavailable": unavailable,
  "settings/agents/connect": {
    region: "pane",
    files: [...connect.files, "settings/write.ts"],
  },
  "settings/agents/connect/api-key": connect,
  "settings/agents/connect/endpoint": connect,
  "settings/agents/remove": remove,
  "settings/workspace-agents": panes,
  "settings/workspace-agents/refused": refused,
  "settings/workspace-agents/unavailable": unavailable,
  "settings/workspace-agents/connect": connect,
  "settings/workspace-agents/connect/endpoint": connect,
  "settings/workspace-agents/remove": remove,
  "settings/workspace-agents/member": member,
  "settings/workspace-agents/member/refused": member,
  "settings/billing/overage": ownerOnTeam,
  "settings/billing/overage/limit": ownerOnTeam,
  "settings/billing/limit-saving": ownerOnTeam,
  "settings/billing/limit-refused": {
    region: "pane",
    files: ["settings/panes/billing-plans.tsx", "settings/write.ts"],
  },
} as const satisfies Record<string, Owner>;
