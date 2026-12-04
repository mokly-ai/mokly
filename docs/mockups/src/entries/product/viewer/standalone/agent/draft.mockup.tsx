import { defineScreen } from "@mokly/mokly";

import {
  AgentDraftAttachScreen,
  AgentDraftScreen,
} from "../../../../../screens/product/viewer/agent-session-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentDraftScreen,
  attach: AgentDraftAttachScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New session",
  description:
    "Agent — the + at the end of the tab row opened a draft tab, Untitled, after the branch's other tabs. Its first message starts a session on the same branch, in the same sandbox as the branch's other sessions.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "draft"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "attach"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "attach",
      title: "Agent · New session · Attach files",
      description:
        "Agent — Cal pressed the attach clip in the composer of the draft tab. A small popover over the clip says Coming soon, and the clip attaches nothing.",
      tags: ["product", "canvas", "viewer", "agent", "attach"],
      props: { state: "attach" },
    },
  ],
});
