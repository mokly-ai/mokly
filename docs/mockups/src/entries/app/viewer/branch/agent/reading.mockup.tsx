import { defineScreen } from "@mokly/mokly";

import { AgentReadingScreen } from "../../../../../screens/product/viewer/agent-read-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/folio-chrome.md",
];

export default defineScreen({
  title: "Agent · Reading the branch",
  description:
    "Agent — Cal opened the Agent tab on his agent branch calummoore/hero-primary-button-7k2q, and the tab reads the branch. Its body says Reading the agent branch under the placeholder of its glyph, with no tab row, no branch line and no composer until the read answers. The pill and the stage keep the branch's newest publication.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "loading"],
  render: (_props, { viewport }) => <AgentReadingScreen viewport={viewport} />,
});
