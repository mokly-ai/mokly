import { defineScreen } from "@mokly/mokly";

import {
  AgentDraftCodexFirstScreen,
  AgentDraftCodexMovedScreen,
  AgentDraftCodexScreen,
} from "../../../../../../screens/product/viewer/agent-model-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentDraftCodexScreen,
  moved: AgentDraftCodexMovedScreen,
  "first-session": AgentDraftCodexFirstScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New session · Codex",
  description:
    "Agent — Cal picked GPT-6.2 Sol High in the model menu of a draft tab. The draft has no message yet, so it stays in its tab and takes Codex: its line says that Codex works on the branch, its field says Message Codex, and the face shows GPT-6.2 Sol High.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "model"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "moved", "first-session"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "moved",
      title: "Agent · New session · Codex · Draft moved",
      description:
        "Agent — Cal picked GPT-6.2 Sol High in his Claude session after its first turn. A session keeps its agent, so a new Codex session opened as a tab after his others, with his draft in its composer. His Claude session keeps its history.",
      tags: ["product", "canvas", "viewer", "agent", "model"],
      props: { state: "moved" },
    },
    {
      slug: "first-session",
      title: "Agent · New session · Codex · Claude session after the move",
      description:
        "Agent — Cal's Claude session right after his draft moved to the new Codex session. Its composer is empty and keeps Opus 5.5 High, and the Codex session stands as a tab after his others. Neither session links to the other.",
      tags: ["product", "canvas", "viewer", "agent", "model"],
      props: { state: "first-session" },
    },
  ],
});
