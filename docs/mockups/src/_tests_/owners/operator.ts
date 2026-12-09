import type { Owner } from "../app-regions";

/**
 * The operator section draws in the settings frames, so each screen answers
 * for the dialog's body. A failed read's Try again is the shared pane error's.
 * The two lists share their layout, so its Clear search and the parts' Next
 * page answer beside the words each list's own module writes.
 */
export const operatorOwners = {
  "product/operator/overview": {
    region: "pane",
    files: ["operator/overview.tsx", "components/resource-state.tsx"],
  },
  "product/operator/users": {
    region: "pane",
    files: [
      "operator/users.tsx",
      "operator/list.tsx",
      "operator/parts.tsx",
      "components/resource-state.tsx",
    ],
  },
  // A fresh environment's list draws no control: the line the list's own
  // module writes is its declared sentence.
  "product/operator/users/none": {
    region: "pane",
    files: ["operator/users.tsx"],
  },
  "product/operator/users/detail": {
    region: "pane",
    files: ["operator/user.tsx", "components/resource-state.tsx"],
  },
  "product/operator/users/detail/not-found": {
    region: "pane",
    files: ["operator/user.tsx"],
  },
  "product/operator/workspaces": {
    region: "pane",
    files: [
      "operator/workspaces.tsx",
      "operator/list.tsx",
      "operator/parts.tsx",
      "components/resource-state.tsx",
    ],
  },
  "product/operator/workspaces/none": {
    region: "pane",
    files: ["operator/workspaces.tsx"],
  },
  "product/operator/workspaces/detail": {
    region: "pane",
    files: ["operator/workspace.tsx", "components/resource-state.tsx"],
  },
  "product/operator/workspaces/detail/not-found": {
    region: "pane",
    files: ["operator/workspace.tsx"],
  },
} as const satisfies Record<string, Owner>;
