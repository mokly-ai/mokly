import { defineScreen } from "@mokly/mokly";

import { AgentReaderScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Following a session",
  description:
    "Agent — Cal follows Alex's session while its turn runs. Only Alex sends messages and publishes, so a line takes the composer's place.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "reader"],
  render: (_props, { viewport }) => <AgentReaderScreen viewport={viewport} />,
});
