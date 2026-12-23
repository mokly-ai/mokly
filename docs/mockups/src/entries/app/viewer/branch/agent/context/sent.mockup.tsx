import { defineScreen } from "@mokly/mokly";

import { AgentContextSentScreen } from "../../../../../../screens/product/viewer/agent-context-screens";

export default defineScreen({
  title: "Agent · Context · Sent",
  description:
    "Agent — Cal sent his message. The chip of its context stays under it in the log, so every reader sees what Claude saw. Claude inspects button.hero-action first. The selection stays, so the composer shows the chip again for the next message.",
  tags: ["product", "canvas", "viewer", "agent", "context", "working"],
  useCasePaths: ["app/flows/agent"],
  render: (_props, { viewport }) => (
    <AgentContextSentScreen viewport={viewport} />
  ),
});
