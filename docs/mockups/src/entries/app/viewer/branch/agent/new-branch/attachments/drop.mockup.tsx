import { defineScreen } from "@mokly/mokly";

import { AgentNewBranchDropScreen } from "../../../../../../../screens/product/viewer/agent-new-branch-attachments";

export default defineScreen({
  title: "Agent · New branch · Attachments · Drop files",
  description:
    "Agent — Cal drags files over the dialog. The drop zone covers the field and the foot until he drops them.",
  tags: ["product", "canvas", "viewer", "agent", "drop"],
  render: (_props, { viewport }) => (
    <AgentNewBranchDropScreen viewport={viewport} />
  ),
});
