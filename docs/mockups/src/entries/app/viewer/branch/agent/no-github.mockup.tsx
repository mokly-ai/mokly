import { defineScreen } from "@mokly/mokly";

import { AgentNoGitHubScreen } from "../../../../../screens/product/viewer/agent-wait-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · No GitHub account",
  description:
    "Agent — Jordan, a member with no connected GitHub account, reads the branch: the bar has no + beside the branch selector, and the right panel has no Agent tab.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "no-github"],
  render: (_props, { viewport }) => <AgentNoGitHubScreen viewport={viewport} />,
});
