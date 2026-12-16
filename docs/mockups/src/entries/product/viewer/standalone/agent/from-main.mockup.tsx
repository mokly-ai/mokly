import { defineScreen } from "@mokly/mokly";

import { AgentFromMainScreen } from "../../../../../screens/product/viewer/agent-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
];

export default defineScreen({
  title: "Agent · From main",
  description:
    "Agent — Cal's agent branch after a finished turn, started from main. The short start branch leaves room on its row, so 1 commit and Open pull request stand beside From main, at the line's end.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent"],
  render: (_props, { viewport }) => <AgentFromMainScreen viewport={viewport} />,
});
