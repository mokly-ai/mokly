import type { Owner } from "../app-regions";

export const memberRemovalOwners = {
  // Losing access is asked in a modal over the list, so the page draws the
  // list beneath and the modal's own two decisions.
  "product/settings/members/remove": {
    region: "pane",
    files: [
      "settings/panes/members-pane.tsx",
      "settings/panes/member-rows.tsx",
      "settings/panes/member-remove.tsx",
    ],
  },
} as const satisfies Record<string, Owner>;
