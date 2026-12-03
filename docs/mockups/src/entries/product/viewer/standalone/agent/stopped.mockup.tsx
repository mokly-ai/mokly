import { defineScreen } from "@mokly/mokly";

import { AgentStoppedLimitScreen } from "../../../../../screens/product/viewer/agent-end-screens";
import { AgentStoppedScreen } from "../../../../../screens/product/viewer/agent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentStoppedScreen,
  "time-limit": AgentStoppedLimitScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Stopped",
  description:
    "Agent — Cal stopped the turn. The reply stays as far as it went, the log says that he stopped it, and the composer is ready again.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "stopped"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "time-limit"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "time-limit",
      title: "Agent · Stopped at the time limit",
      description:
        "Agent — Mokly stopped the turn after 2 hours, the longest that a turn runs. The log says why, the reply stays as far as it went, and the composer is ready again.",
      tags: ["product", "canvas", "viewer", "agent", "time-limit"],
      props: { state: "time-limit" },
    },
  ],
});
