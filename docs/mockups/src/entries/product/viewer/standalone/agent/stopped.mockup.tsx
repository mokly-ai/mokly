import { defineScreen } from "@mokly/mokly";

import { AgentStoppedScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Stopped",
  description:
    "Agent — Cal stopped the turn. The reply stays as far as it went, the log says that he stopped it, and the composer is ready again.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "stopped"],
  render: (_props, { viewport }) => <AgentStoppedScreen viewport={viewport} />,
});
