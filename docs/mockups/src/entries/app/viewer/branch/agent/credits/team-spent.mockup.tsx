import { defineScreen } from "@mokly/mokly";

import {
  AgentTeamSpentReaderScreen,
  AgentTeamSpentScreen,
} from "../../../../../../screens/product/viewer/agent-spent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentTeamSpentScreen,
  reader: AgentTeamSpentReaderScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/agent-usage.md",
  "docs/protocol/cloud/billing.md",
];

export default defineScreen({
  title: "Agent · Session minutes spent on Team",
  description:
    "Agent — a Team workspace used its session minutes and has no overage room left, so it gets no new sandbox time until its billing period renews. The branch's sandbox pauses, so the pill says Paused and the stage shows the branch's newest publication. The notice says when sessions resume, and Cal, an owner, gets Open billing, which opens Billing at the pool.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "spent"],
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
      title: "Agent · Session minutes spent on Team · Reader",
      description:
        "Agent — the same notice for Alex, an admin who is not an owner, on his own session: no Open billing, and the sentence that asks an owner to raise the overage limit.",
      tags: ["product", "canvas", "viewer", "agent", "reader"],
      props: { state: "reader" },
    },
  ],
});
