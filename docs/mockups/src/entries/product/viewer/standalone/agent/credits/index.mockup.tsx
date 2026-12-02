import { defineScreen } from "@mokly/mokly";

import {
  AgentCreditsLimitScreen,
  AgentCreditsLowScreen,
  AgentCreditsOverageScreen,
  AgentCreditsScreen,
  AgentCreditsTrialScreen,
} from "../../../../../../screens/product/viewer/agent-start-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentCreditsScreen,
  low: AgentCreditsLowScreen,
  overage: AgentCreditsOverageScreen,
  limit: AgentCreditsLimitScreen,
  trial: AgentCreditsTrialScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · On Mokly credits",
  description:
    "Agent — the turn ran on Mokly credits, because neither Cal nor the workspace has a login. A line over the composer says what is left this month.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "credits"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "low", "overage", "limit", "trial"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "low",
      title: "Agent · Mokly credits low",
      description:
        "Agent — the month's Mokly credits run low. The line takes the warning ink on its glyph.",
      tags: ["product", "canvas", "viewer", "agent", "low"],
      props: { state: "low" },
    },
    {
      slug: "overage",
      title: "Agent · Overage on Team",
      description:
        "Agent — a Team workspace used its credits and runs on overage, up to the limit that an owner set. The line says how much of the limit is used.",
      tags: ["product", "canvas", "viewer", "agent", "overage"],
      props: { state: "overage" },
    },
    {
      slug: "limit",
      title: "Agent · Overage limit reached on Team",
      description:
        "Agent — a Team workspace spent its Mokly credits and reached the overage limit that an owner set. Neither Cal nor the workspace has a login, so the notice in the composer's place offers Connect Claude, and its line says that the limit is reached.",
      tags: ["product", "canvas", "viewer", "agent", "limit"],
      props: { state: "limit" },
    },
    {
      slug: "trial",
      title: "Agent · Trial credit on Free",
      description:
        "Agent — on Free, a turn with no login runs on Cal's own trial credit, on the workspace's public project. The line says what is left of it.",
      tags: ["product", "canvas", "viewer", "agent", "trial"],
      props: { state: "trial" },
    },
  ],
});
