import { defineScreen } from "@mokly/mokly";

import { AgentReviewerScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Reviewer",
  description:
    "Agent — Sam reviews, and a reviewer starts no session, so the panel offers Alex's session on the branch to follow.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "reviewer"],
  render: (_props, { viewport }) => <AgentReviewerScreen viewport={viewport} />,
});
