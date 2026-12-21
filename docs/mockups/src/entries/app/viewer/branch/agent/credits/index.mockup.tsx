import { defineScreen } from "@mokly/mokly";

import {
  AgentCreditsLowScreen,
  AgentCreditsOverageScreen,
  AgentCreditsScreen,
  AgentCreditsTrialScreen,
  AgentCreditsUsedUpScreen,
} from "../../../../../../screens/product/viewer/agent-credit-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentCreditsScreen,
  low: AgentCreditsLowScreen,
  overage: AgentCreditsOverageScreen,
  "used-up": AgentCreditsUsedUpScreen,
  trial: AgentCreditsTrialScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-usage.md",
];

export default defineScreen({
  title: "Agent · On Mokly credits",
  description:
    "Agent — the turn ran on Mokly credits, because neither Cal nor the workspace has a login. A line over the composer says what is left until the billing period renews.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "credits"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "low", "overage", "used-up", "trial"] },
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
        "Agent — a tenth or less of the period's Mokly credits is left. The line takes the warning ink on its glyph.",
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
      slug: "used-up",
      title: "Agent · Mokly credits used up on Team",
      description:
        "Agent — after Cal's turn on Mokly credits, the Team workspace used up its Mokly credits and its overage room. The line says that the Mokly credits are used up until the billing period renews, in the warning ink, and names no cause, because a trial and an overage price that Stripe cannot bill also leave no overage room. The composer stays, and a message that no login can run then gets the notice of the overage limit.",
      tags: ["product", "canvas", "viewer", "agent", "spent"],
      props: { state: "used-up" },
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
