import { defineScreen } from "@mokly/mokly";

import {
  AgentPausedLimitScreen,
  AgentPausedScreen,
} from "../../../../../screens/product/viewer/agent-wait-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentPausedScreen,
  limit: AgentPausedLimitScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Paused",
  description:
    "Agent — the branch's sandbox paused after 10 minutes with no turn and no reader. The stage shows the branch's newest publication, and the pill names its short SHA. The next message resumes the sandbox.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "paused"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "limit"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "limit",
      title: "Agent · Paused · At the limit",
      description:
        "Agent — Cal's message would resume the sandbox while the workspace's two running sandboxes both run turns. The refusal names each running branch with its start branch and its running session, and the composer keeps the message.",
      tags: ["product", "canvas", "viewer", "agent", "limit"],
      props: { state: "limit" },
    },
  ],
});
