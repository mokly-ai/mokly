import { defineScreen } from "@mokly/mokly";

import { AgentForkScreen } from "../../../../../screens/product/viewer/agent-start-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Fork pull request",
  description:
    "Agent — Sam's pull request comes from a fork, where the App cannot write, so no session starts. The panel offers the switcher.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "fork"],
  render: (_props, { viewport }) => <AgentForkScreen viewport={viewport} />,
});
