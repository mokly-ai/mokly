import { defineScreen } from "@mokly/mokly";

import { AgentBuildFailedScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/viewer-chrome-live-stage.md",
];

export default defineScreen({
  title: "Agent · Build failed",
  description:
    "Agent — Claude's first turn runs, and serve's newest rebuild failed after its edit, with no rebuild waiting or running. The stage's tag row says Build failed in place of Live, on the canvas section's head and on a phone's entry bar, and the pill keeps Live, because serve still serves the last screens that built. The tag offers nothing more: Cal asks Claude in the composer, and Claude reads serve's errors itself.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "error"],
  render: (_props, { viewport }) => (
    <AgentBuildFailedScreen viewport={viewport} />
  ),
});
