import { defineScreen } from "@mokly/mokly";

import { AgentHistoryRefusedScreen } from "../../../../../screens/product/viewer/agent-row-screens";
import { AgentHistoryScreen } from "../../../../../screens/product/viewer/agent-session-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentHistoryScreen,
  refused: AgentHistoryRefusedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · Session history",
  description:
    "Agent — Cal hid Alex's tab, and the session history at the row's end lists every session of the branch, newest first: Alex's as hidden, which a press shows again, and Cal's own. On a phone the history is a sheet.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "history"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "refused"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "refused",
      title: "Agent · Session history · Hide refused",
      description:
        "Agent — Cal pressed the × of his shown tab while Mokly was busy. The cause stands above the tab row, which keeps both tabs and the ×, and Details stands beneath it. Another press of the × hides the tab.",
      tags: ["product", "canvas", "viewer", "agent", "history"],
      props: { state: "refused" },
    },
  ],
});
