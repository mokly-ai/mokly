import { defineScreen } from "@mokly/mokly";

import { AgentPublishingScreen } from "../../../../../screens/product/viewer/agent-publish-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Publishing",
  description:
    "Agent — Publish runs on main, the default branch, so the line under it says that it opens a pull request. The control is busy until GitHub answers.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "publishing"],
  render: (_props, { viewport }) => (
    <AgentPublishingScreen viewport={viewport} />
  ),
});
