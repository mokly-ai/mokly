import { defineScreen } from "@mokly/mokly";

import { AgentDraftScreen } from "../../../../../screens/product/viewer/agent-session-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New session",
  description:
    "Agent — the + at the end of the tab row opened a draft tab, Untitled, after the branch's other tabs. Its first message starts a session on the same branch, in the same sandbox as the branch's other sessions.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "draft"],
  render: (_props, { viewport }) => <AgentDraftScreen viewport={viewport} />,
});
