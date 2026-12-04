import { defineScreen } from "@mokly/mokly";

import { AgentHistoryScreen } from "../../../../../screens/product/viewer/agent-session-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Session history",
  description:
    "Agent — Cal hid Alex's tab, and the session history at the row's end lists every session of the branch, newest first: Alex's as hidden, which a press shows again, and Cal's own. On a phone the history is a sheet.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "history"],
  render: (_props, { viewport }) => <AgentHistoryScreen viewport={viewport} />,
});
