import { defineScreen } from "@mokly/mokly";

import { AgentReaderScreen } from "../../../../../screens/product/viewer/agent-session-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Following a session",
  description:
    "Agent — Cal follows Alex's session on his branch while its turn runs. Only Alex sends its messages and stops its turns, so a line takes the composer's place.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "reader"],
  render: (_props, { viewport }) => <AgentReaderScreen viewport={viewport} />,
});
