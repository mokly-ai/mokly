import { defineScreen } from "@mokly/mokly";

import {
  AgentStoppedLimitScreen,
  AgentStoppedScreen,
} from "../../../../../screens/product/viewer/agent-session-screens";
import {
  AgentStoppedCreditsScreen,
  AgentStoppedMinutesScreen,
} from "../../../../../screens/product/viewer/agent-spent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentStoppedScreen,
  "time-limit": AgentStoppedLimitScreen,
  minutes: AgentStoppedMinutesScreen,
  credits: AgentStoppedCreditsScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Stopped",
  description:
    "Agent — Cal stopped the turn after Claude edited one file. Claude's work stays as far as it went, the log says that he stopped it, and the turn's time and the edited file's chip follow, as under a finished turn. The composer is ready again.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "stopped"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "time-limit", "minutes", "credits"] },
    },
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
        "Agent — Mokly stopped the turn after 2 hours, the longest that a turn runs. The log says why, Claude's work stays as far as it went, and the composer is ready again.",
      tags: ["product", "canvas", "viewer", "agent", "time-limit"],
      props: { state: "time-limit" },
    },
    {
      slug: "minutes",
      title: "Agent · Stopped when the session minutes ran out",
      description:
        "Agent — Mokly stopped the turn when the Team workspace's session minutes ran out with no overage room left. The log says why, and Claude's work stays as far as it went. The sandbox stays paused, so the pill says Paused, and the spent notice with Open billing takes the composer's place.",
      tags: ["product", "canvas", "viewer", "agent", "spent"],
      props: { state: "minutes" },
    },
    {
      slug: "credits",
      title: "Agent · Stopped when the Mokly credits ran out",
      description:
        "Agent — Mokly stopped the turn when the Team workspace's Mokly credits ran out at its overage limit. The log says why, and Claude's work stays as far as it went. The composer stays, and the credit line over it says that the Mokly credits are used up until the billing period renews, in the warning ink.",
      tags: ["product", "canvas", "viewer", "agent", "limit"],
      props: { state: "credits" },
    },
  ],
});
