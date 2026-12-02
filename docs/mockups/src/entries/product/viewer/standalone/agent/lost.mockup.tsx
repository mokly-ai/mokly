import { defineScreen } from "@mokly/mokly";

import { AgentLostScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Session lost",
  description:
    "Agent — the session's sandbox was lost. The log stays, and in the composer's place the notice says that its unpublished changes are lost, with Start a new session and the reference in Details.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "lost"],
  render: (_props, { viewport }) => <AgentLostScreen viewport={viewport} />,
});
