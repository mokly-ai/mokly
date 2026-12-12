import { defineScreen } from "@mokly/mokly";

import { AgentNewBranchLimitScreen } from "../../../../../../screens/product/viewer/agent-new-branch-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
  "docs/protocol/cloud/agent-sessions-sandbox.md",
];

export default defineScreen({
  title: "Agent · New branch · Two branches running",
  description:
    "Agent — Cal pressed Create while two branches of his workspace run turns. The dialog lists both branches with their sessions, says why the start waits directly above the field, which keeps his message, and Create reads Try again, with Details beneath the foot.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "limit"],
  render: (_props, { viewport }) => (
    <AgentNewBranchLimitScreen viewport={viewport} />
  ),
});
