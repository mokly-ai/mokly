import { defineScreen } from "@mokly/mokly";

import { AgentReplyScreen } from "../../../../../screens/product/viewer/agent-reply-screens";

export default defineScreen({
  title: "Agent · Markdown reply",
  description:
    "Agent — Cal asked what changed and how to check it, and Claude answered in Markdown with no tool call: a heading, a strong lead line, points with names in code chips, numbered steps, a table and a code block, each drawn as its mark rather than its text.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/viewer-chrome-agent.md",
    "docs/protocol/cloud/viewer-chrome-agent-replies.md",
  ],
  tags: ["product", "canvas", "viewer", "agent", "reply"],
  render: (_props, { viewport }) => <AgentReplyScreen viewport={viewport} />,
});
