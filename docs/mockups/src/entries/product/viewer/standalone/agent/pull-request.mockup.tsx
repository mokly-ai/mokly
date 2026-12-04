import { defineScreen } from "@mokly/mokly";

import { AgentPullRequestScreen } from "../../../../../screens/product/viewer/agent-session-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/github-app-requests.md",
];

export default defineScreen({
  title: "Agent · Pull request opened",
  description:
    "Agent — Open pull request opened the branch's pull request into calummoore/sydney-v1, and the branch line links Pull request #5 on GitHub in its place.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "pull-request"],
  render: (_props, { viewport }) => (
    <AgentPullRequestScreen viewport={viewport} />
  ),
});
