import { defineScreen } from "@mokly/mokly";

import { AgentSignInScreen } from "../../../../../screens/product/viewer/agent-wait-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/github-sign-in.md",
];

export default defineScreen({
  title: "Agent · Sign in with GitHub again",
  description:
    "Agent — Mokly holds no GitHub token of Cal's that a turn can use, or can no longer refresh it. The + and the Agent tab stay, and the notice in the composer's place asks him to sign in with GitHub again.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "sign-in"],
  render: (_props, { viewport }) => <AgentSignInScreen viewport={viewport} />,
});
