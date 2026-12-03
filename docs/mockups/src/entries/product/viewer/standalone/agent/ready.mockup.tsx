import { defineScreen } from "@mokly/mokly";

import {
  AgentPickedScreen,
  AgentPickingScreen,
  AgentReadyClosedScreen,
  AgentReadyScreen,
} from "../../../../../screens/product/viewer/agent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentReadyScreen,
  picking: AgentPickingScreen,
  picked: AgentPickedScreen,
  closed: AgentReadyClosedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Ready",
  description:
    "Agent — the session is ready for its first message, on the Agent tab of the right panel. Its screens are on the stage, and the log says the commit it started at.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "ready"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "picking", "picked", "closed"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "picking",
      title: "Agent · Ready · Picking",
      description:
        "Agent — Cal pressed Pick in the Agent tab. The composer says to pick an element on a frame, with Cancel, and the canvas is zoomed in on the frame that he picks from.",
      tags: ["product", "canvas", "viewer", "agent", "picking"],
      props: { state: "picking" },
    },
    {
      slug: "picked",
      title: "Agent · Ready · Picked element",
      description:
        "Agent — Cal picked the hero's Button on the stage. The frame selects it, and the composer holds its chip, with the control that removes it.",
      tags: ["product", "canvas", "viewer", "agent", "picked"],
      props: { state: "picked" },
    },
    {
      slug: "closed",
      title: "Agent · Ready · Sheet closed",
      description:
        "Agent — on a phone, Cal closed the right panel's sheet: the dock names the Agent tab, which opens the sheet on it again. A desktop keeps the tab in the right panel.",
      tags: ["product", "canvas", "viewer", "agent", "closed"],
      props: { state: "closed" },
    },
  ],
});
