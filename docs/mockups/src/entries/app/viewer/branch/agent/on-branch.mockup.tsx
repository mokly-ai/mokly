import { defineScreen } from "@mokly/mokly";

import { AgentOnBranchScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Draft on a branch",
  description:
    "Agent — calummoore/sydney-v1, the branch that Cal reads, has no sessions and is not the default branch: a draft with a typed message and no line over the composer, because its first message starts Claude on that branch.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent"],
  render: (_props, { viewport }) => <AgentOnBranchScreen viewport={viewport} />,
});
