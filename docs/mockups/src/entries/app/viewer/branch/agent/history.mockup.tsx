import { defineScreen } from "@mokly/mokly";

import {
  AgentHistoryAllHiddenScreen,
  AgentHistoryRefusedScreen,
  AgentHistoryReviewerScreen,
} from "../../../../../screens/product/viewer/agent-row-screens";
import { AgentHistoryScreen } from "../../../../../screens/product/viewer/agent-session-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentHistoryScreen,
  refused: AgentHistoryRefusedScreen,
  "all-hidden": AgentHistoryAllHiddenScreen,
  reviewer: AgentHistoryReviewerScreen,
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
    properties: {
      state: { enum: ["default", "refused", "all-hidden", "reviewer"] },
    },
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
    {
      slug: "all-hidden",
      title: "Agent · Session history · Every tab hidden",
      description:
        "Agent — Cal hid every tab, so the draft is the row's only tab, and he opened the session history. It lists both sessions of the branch as Hidden, and a press shows a tab again. On a phone the history is a sheet.",
      tags: ["product", "canvas", "viewer", "agent", "history"],
      props: { state: "all-hidden" },
    },
    {
      slug: "reviewer",
      title: "Agent · Session history · Reviewer",
      description:
        "Agent — Sam, a reviewer, hid every tab and opened the session history. His row holds no tab and no +, and the history lists both sessions as Hidden, so a press shows a tab again. On a phone the history is a sheet.",
      tags: ["product", "canvas", "viewer", "agent", "reviewer"],
      props: { state: "reviewer" },
    },
  ],
});
