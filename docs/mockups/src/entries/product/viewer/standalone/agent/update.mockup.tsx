import { defineScreen } from "@mokly/mokly";

import {
  AgentUpdateRunningScreen,
  AgentUpdateScreen,
} from "../../../../../screens/product/viewer/agent-end-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentUpdateScreen,
  running: AgentUpdateRunningScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/agent-sessions.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Update session",
  description:
    "Agent — Cal pressed Update session after the branch got a new commit. The update ran as a turn: Claude moved the change onto the new commit and resolved its overlap in the hero, so Publish is ready again.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "update"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "running"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "running",
      title: "Agent · Update session · Running",
      description:
        "Agent — the update's turn runs: the change is on the new commit, the overlap's step runs, and Stop takes Send's place until the turn ends.",
      tags: ["product", "canvas", "viewer", "agent", "running"],
      props: { state: "running" },
    },
  ],
});
