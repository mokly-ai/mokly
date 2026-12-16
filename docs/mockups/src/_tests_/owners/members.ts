import { shared } from "../app-regions";
import type { Owner } from "../app-regions";

/** The pane's list: its heading, Invite, the rows and their menus. */
const list = [
  "settings/panes/members-pane.tsx",
  "settings/panes/member-rows.tsx",
] as const;

export const memberOwners = {
  "product/settings/members": {
    region: "pane",
    files: [...list, ...shared],
  },
  // The pane asked for by its address while the settings scope loads. The
  // scope's wait names the scope read, and the pane's own waiting list draws
  // its row and Invite.
  "product/settings/members/scope-loading": {
    region: "pane",
    files: [...list, "settings/scope-wait.tsx"],
  },
  // A person's row menu, open over the list.
  "product/settings/members/menu": {
    region: "pane",
    files: [...list],
  },
  // The invite modal and Send invitation's write, over the list.
  "product/settings/members/invite": {
    region: "pane",
    files: [...list, "settings/panes/member-invite.tsx"],
  },
  "product/settings/members/invitation-sending": {
    region: "pane",
    files: [...list, "settings/panes/member-invite.tsx"],
  },
  // The role modal and Save role's write, over the list.
  "product/settings/members/role": {
    region: "pane",
    files: [...list, "settings/panes/member-details.tsx"],
  },
  "product/settings/members/role-saving": {
    region: "pane",
    files: [...list, "settings/panes/member-details.tsx"],
  },
  // The confirmation that revokes an invitation, and its write. The
  // application asks it in a modal of its own once it draws the list.
  "product/settings/members/revoke": {
    region: "pane",
    pending: "settings/panes/member-revoke.tsx",
  },
  "product/settings/members/invitation-revoking": {
    region: "pane",
    pending: "settings/panes/member-revoke.tsx",
  },
} as const satisfies Record<string, Owner>;
