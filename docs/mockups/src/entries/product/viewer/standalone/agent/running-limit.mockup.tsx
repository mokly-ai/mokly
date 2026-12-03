import { defineScreen } from "@mokly/mokly";

import { AgentRunningLimitScreen } from "../../../../../screens/product/viewer/agent-end-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/agent-sessions.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
];

export default defineScreen({
  title: "Agent · Two sessions running",
  description:
    "Agent — the workspace already runs two sessions, so Start session is refused. The panel lists the running sessions with their branches, and each row opens its session, where it can end.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "refused"],
  render: (_props, { viewport }) => (
    <AgentRunningLimitScreen viewport={viewport} />
  ),
});
