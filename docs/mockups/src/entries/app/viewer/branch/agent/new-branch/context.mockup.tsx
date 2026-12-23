import { defineScreen } from "@mokly/mokly";

import { AgentNewBranchContextScreen } from "../../../../../../screens/product/viewer/agent-new-branch-attachments";

export default defineScreen({
  title: "Agent · New branch · Context",
  description:
    "Agent — Cal opened New branch from Home with the hero's Get started button selected. The chip button.hero-action in Home stands over his first message, with Remove, and goes with it to the new branch.",
  tags: ["product", "canvas", "viewer", "agent", "context"],
  render: (_props, { viewport }) => (
    <AgentNewBranchContextScreen viewport={viewport} />
  ),
});
