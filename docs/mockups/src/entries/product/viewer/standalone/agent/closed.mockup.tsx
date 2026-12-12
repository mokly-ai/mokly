import { defineScreen } from "@mokly/mokly";

import { AgentClosedScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
];

export default defineScreen({
  title: "Agent · Sheet closed",
  description:
    "Agent — on a phone, Cal closed the right panel's sheet: the dock names the Agent tab, which opens the sheet on it again. A desktop keeps the tab in the right panel.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "closed"],
  render: (_props, { viewport }) => <AgentClosedScreen viewport={viewport} />,
});
