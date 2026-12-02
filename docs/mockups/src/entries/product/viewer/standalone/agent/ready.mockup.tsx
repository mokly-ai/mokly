import { defineScreen } from "@mokly/mokly";

import {
  AgentPickedScreen,
  AgentReadyScreen,
} from "../../../../../screens/product/viewer/agent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentReadyScreen,
  picked: AgentPickedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Ready",
  description:
    "Agent — the session is ready for its first message. Its screens are on the stage, and the log says the commit it started at.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "ready"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "picked"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "picked",
      title: "Agent · Ready · Picked element",
      description:
        "Agent — Cal picked the hero's Button on the stage. The frame selects it, and the composer holds its chip, with the control that removes it.",
      tags: ["product", "canvas", "viewer", "agent", "picked"],
      props: { state: "picked" },
    },
  ],
});
