import { defineScreen } from "@mokly/mokly";

import {
  AgentReviewerBranchScreen,
  AgentReviewerScreen,
} from "../../../../../screens/product/viewer/agent-session-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentReviewerScreen,
  "no-sessions": AgentReviewerBranchScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Reviewer",
  description:
    "Agent — Sam reviews, and a reviewer starts nothing: the bar has no + and the tab row no +, and a line names the session's starter in the composer's place. Sam reads Cal's session.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "reviewer"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "no-sessions"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "no-sessions",
      title: "Agent · Reviewer · No sessions",
      description:
        "Agent — Sam reads a branch that Mokly did not make: the Agent tab shows its empty state, with no composer.",
      tags: ["product", "canvas", "viewer", "agent", "reviewer"],
      props: { state: "no-sessions" },
    },
  ],
});
