import { defineScreen } from "@mokly/mokly";

import { AgentNoLoginScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · No login",
  description:
    "Agent — a ready session with no login for its next turn: Cal has no login of his own, the workspace has none, and his trial credit is used. Connect Claude opens his Agents pane.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "no-login"],
  render: (_props, { viewport }) => <AgentNoLoginScreen viewport={viewport} />,
});
