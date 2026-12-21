import { defineScreen } from "@mokly/mokly";

import {
  AgentCreditsLimitReaderScreen,
  AgentCreditsLimitScreen,
} from "../../../../../../screens/product/viewer/agent-credit-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentCreditsLimitScreen,
  reader: AgentCreditsLimitReaderScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/agent-usage.md",
  "docs/protocol/cloud/agent-logins.md",
];

export default defineScreen({
  title: "Agent · Overage limit reached on Team",
  description:
    "Agent — a Team workspace spent its Mokly credits and reached the overage limit that an owner set, until its billing period renews. Neither Cal nor the workspace has a login, so Mokly refused Cal's next message, and the notice in the composer's place offers Connect Claude, and Cal, an owner, also Open billing, which opens Billing at the pool.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "limit"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "reader"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "reader",
      title: "Agent · Overage limit reached on Team · Reader",
      description:
        "Agent — the same notice for Alex, an admin who is not an owner, on his own session: Connect Claude alone.",
      tags: ["product", "canvas", "viewer", "agent", "reader"],
      props: { state: "reader" },
    },
  ],
});
