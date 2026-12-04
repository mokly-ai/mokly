import { defineScreen } from "@mokly/mokly";

import { AgentDiffScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Open diff",
  description:
    "Agent — Cal pressed the chip of home.tsx at the foot of his finished turn: the file's diff shows inline, under the turn, with its path and its counts over its lines, an added line on the signal tint and a removed one on the danger tint. A press on the pressed chip closes it.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "diff"],
  render: (_props, { viewport }) => <AgentDiffScreen viewport={viewport} />,
});
