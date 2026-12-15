import { defineScreen } from "@mokly/mokly";

import { AgentLiveRefusedScreen } from "../../../../../screens/product/viewer/agent-live-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Live screens refused",
  description:
    "Agent — the session host refused the screen cookie of Cal's live agent branch, so its live screens cannot open. The bar names the branch as Live, and the stage holds one card with the request reference and Try again, which asks the host again.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "error"],
  render: (_props, { viewport }) => (
    <AgentLiveRefusedScreen viewport={viewport} />
  ),
});
