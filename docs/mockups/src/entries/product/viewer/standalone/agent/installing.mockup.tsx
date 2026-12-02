import { defineScreen } from "@mokly/mokly";

import { AgentInstallingScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Installing",
  description:
    "Agent — the session installs its dependencies: the start's first step is done, the install runs and the screens open next. The composer waits, and the stage keeps the publication.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "installing"],
  render: (_props, { viewport }) => (
    <AgentInstallingScreen viewport={viewport} />
  ),
});
