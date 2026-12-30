import type { TabBranch } from "../../../viewer/agent/state";

/** A shown branch whose own read gives its sessions, so nothing lists it. */
export const madeBranch: TabBranch = {
  kind: "branch",
  name: "jo/london-1234",
  isDefault: false,
  listed: { status: "loading" },
};
