import { defineScreen } from "@mokly/mokly";

import { AgentNewBranchDropScreen } from "../../../../../../../screens/product/viewer/agent-new-branch-attachments";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
];

export default defineScreen({
  title: "Agent · New branch · Attachments · Drop files",
  description:
    "Agent — Cal drags files over the dialog. The drop zone covers the field and the foot until he drops them.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "drop"],
  render: (_props, { viewport }) => (
    <AgentNewBranchDropScreen viewport={viewport} />
  ),
});
