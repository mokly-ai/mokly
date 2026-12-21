import { defineScreen } from "@mokly/mokly";

import { AgentNewBranchPasteScreen } from "../../../../../../../screens/product/viewer/agent-new-branch-attachments";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
];

export default defineScreen({
  title: "Agent · New branch · Attachments · Pasted",
  description:
    "Agent — in the dialog, Cal pasted a stack trace of more than 40 lines, which became Pasted text.txt, and a screenshot, which became Pasted image.png. His first message stays in the field.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "paste"],
  render: (_props, { viewport }) => (
    <AgentNewBranchPasteScreen viewport={viewport} />
  ),
});
