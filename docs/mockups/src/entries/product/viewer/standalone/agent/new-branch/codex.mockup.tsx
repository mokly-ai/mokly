import { defineScreen } from "@mokly/mokly";

import { AgentNewBranchCodexScreen } from "../../../../../../screens/product/viewer/agent-new-branch-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New branch · Codex",
  description:
    "Agent — Cal picked GPT-6.2 Sol High in the dialog's model menu. The new branch's first session takes Codex, the agent of that model, so the field is named Message Codex, and the face shows the model.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "model"],
  render: (_props, { viewport }) => (
    <AgentNewBranchCodexScreen viewport={viewport} />
  ),
});
