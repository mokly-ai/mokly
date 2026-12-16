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
 * panes open, in its own file, as GitHub's Remove has one. Codex's Connect,
 * Remove and refused row draw the same labels as Claude's, so they answer to
 * the same files. A drawing that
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

/**
 * The Favourites section of the member's own pane, which the application
 * draws in Milestone 5 of the Codex sessions plan.
 */
const favourites = {
  region: "pane",
  pending: "settings/panes/agents-favourites.tsx",
} as const;

export const agentLoginOwners = {
  "product/settings/agents": panes,
  "product/settings/agents/refused": refused,
  "product/settings/agents/unavailable": unavailable,
  "product/settings/agents/connect": {
    region: "pane",
    files: [...connect.files, "settings/write.ts"],
  },
  "product/settings/agents/connect/api-key": connect,
  "product/settings/agents/connect/endpoint": connect,
  "product/settings/agents/remove": remove,
  "product/settings/agents/connect-codex": connect,
  "product/settings/agents/connect-codex/endpoint": connect,
  "product/settings/agents/remove-codex": remove,
  "product/settings/agents/refused-codex": refused,
  "product/settings/agents/favourites": favourites,
  "product/settings/agents/favourites/empty": favourites,
  "product/settings/agents/favourites/add": favourites,
  "product/settings/agents/favourites/limit": favourites,
  "product/settings/agents/favourites/failed": favourites,
  "product/settings/agents/favourites/no-free-effort": favourites,
  "product/settings/agents/favourites/picker": favourites,
  "product/settings/agents/favourites/hidden": favourites,
  "product/settings/workspace-agents": panes,
  "product/settings/workspace-agents/refused": refused,
  "product/settings/workspace-agents/unavailable": unavailable,
  "product/settings/workspace-agents/connect": connect,
  "product/settings/workspace-agents/connect/endpoint": connect,
  "product/settings/workspace-agents/remove": remove,
  "product/settings/workspace-agents/connect-codex": connect,
  "product/settings/workspace-agents/connect-codex/endpoint": connect,
  "product/settings/workspace-agents/remove-codex": remove,
  "product/settings/workspace-agents/refused-codex": refused,
  "product/settings/workspace-agents/member": member,
  "product/settings/workspace-agents/member/refused": member,
  "product/settings/billing/overage": ownerOnTeam,
  "product/settings/billing/overage/limit": ownerOnTeam,
  "product/settings/billing/limit-saving": ownerOnTeam,
  "product/settings/billing/limit-refused": {
    region: "pane",
    files: ["settings/panes/billing-plans.tsx", "settings/write.ts"],
  },
} as const satisfies Record<string, Owner>;
