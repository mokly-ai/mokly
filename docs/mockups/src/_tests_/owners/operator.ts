import type { Owner } from "../app-regions";

/**
 * The operator section draws in the settings frames, so each screen answers
 * for the dialog's body. The application has not drawn the section yet, so
 * each screen names the file that will draw it, which the operator section
 * plan's screens milestone adds.
 */
export const operatorOwners = {
  "product/operator/overview": {
    region: "pane",
    pending: "operator/overview.tsx",
  },
  "product/operator/users": { region: "pane", pending: "operator/users.tsx" },
  "product/operator/users/detail": {
    region: "pane",
    pending: "operator/user.tsx",
  },
  "product/operator/users/detail/not-found": {
    region: "pane",
    pending: "operator/user.tsx",
  },
  "product/operator/workspaces": {
    region: "pane",
    pending: "operator/workspaces.tsx",
  },
  "product/operator/workspaces/detail": {
    region: "pane",
    pending: "operator/workspace.tsx",
  },
  "product/operator/workspaces/detail/not-found": {
    region: "pane",
    pending: "operator/workspace.tsx",
  },
} as const satisfies Record<string, Owner>;
