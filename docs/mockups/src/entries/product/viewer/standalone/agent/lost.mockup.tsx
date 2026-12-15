import { defineScreen } from "@mokly/mokly";

import { AgentLostScreen } from "../../../../../screens/product/viewer/agent-wait-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Sandbox lost",
  description:
    "Agent — the branch's sandbox was lost. The log says that the edits that were not pushed are lost, the pill says Paused, and the stage shows the branch's newest publication. The next message starts a new sandbox from the branch as pushed.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "lost"],
  render: (_props, { viewport }) => <AgentLostScreen viewport={viewport} />,
});
