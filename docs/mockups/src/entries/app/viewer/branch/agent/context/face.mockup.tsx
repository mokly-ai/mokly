import { defineScreen } from "@mokly/mokly";

import {
  AgentContextFaceScreen,
  AgentContextFaceSentScreen,
} from "../../../../../../screens/product/viewer/agent-context-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentContextFaceScreen,
  sent: AgentContextFaceSentScreen,
};

export default defineScreen({
  title: "Agent · Context · Attachment look",
  description:
    "Agent — the context chip in the attachment chip's look: a tile with the element glyph, then button.hero-action over Home · Desktop, first before the screenshot and the console log.",
  tags: ["product", "canvas", "viewer", "agent", "context"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "sent"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "sent",
      title: "Agent · Context · Attachment look · Sent",
      description:
        "Agent — the sent message with its context chip in the attachment chip's look under it, while Claude works.",
      tags: ["product", "canvas", "viewer", "agent", "context", "working"],
      props: { state: "sent" },
    },
  ],
});
