import { shared } from "../app-regions";
import type { Owner } from "../app-regions";

/** The pane's list under its heading, with Invite. */
const pane = "settings/panes/members-pane.tsx";

/**
 * The pane with its rows. The rows file writes a drawn label only where a
 * screen draws the role choice, or Revoke invitation, which is both a row's
 * menu entry and the revoke modal's control. A row's trigger has no text, and
 * its badges and its open menu's entries are no button the comparison reads,
 * so a screen that draws the list alone credits the pane alone.
 */
const list = [pane, "settings/panes/member-rows.tsx"] as const;

export const memberOwners = {
  "product/settings/members": {
    region: "pane",
    files: [pane, ...shared],
  },
  // The pane asked for by its address while the settings scope loads. The
  // scope's wait names the scope read, and the pane's own waiting list draws
  // its row and Invite.
  "product/settings/members/scope-loading": {
    region: "pane",
    files: [pane, "settings/scope-wait.tsx"],
  },
  // A person's row menu, open over the list.
  "product/settings/members/menu": {
    region: "pane",
    files: [pane],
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
  // The confirmation that revokes an invitation, and its write, in a modal
  // of its own over the list.
  "product/settings/members/revoke": {
    region: "pane",
    files: [...list, "settings/panes/member-revoke.tsx"],
  },
  "product/settings/members/invitation-revoking": {
    region: "pane",
    files: [pane, "settings/panes/member-revoke.tsx"],
  },
} as const satisfies Record<string, Owner>;
