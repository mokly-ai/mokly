import { defineScreen } from "@mokly/mokly";

import { AgentMessagesPausedScreen } from "../../../../../screens/product/viewer/agent-refused-screens";

export default defineScreen({
  title: "Agent · Messages paused",
  description:
    "Agent — the operator paused agent messages. The quiet line over Cal's composer says so before he tries, with no action, and Send is off. A turn that already runs finishes. A send that the API refuses as paused, from a page that read the answer before the pause, keeps the draft and shows the same line.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/viewer-chrome-agent.md",
    "docs/protocol/cloud/operator-switches.md",
  ],
  tags: ["product", "canvas", "viewer", "agent", "paused"],
  render: (_props, { viewport }) => (
    <AgentMessagesPausedScreen viewport={viewport} />
  ),
});
