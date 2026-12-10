import { defineScreen } from "@mokly/mokly";

import {
  AgentSubagentOpenScreen,
  AgentSubagentRunningScreen,
  AgentSubagentScreen,
  AgentSubagentUntitledScreen,
} from "../../../../../screens/product/viewer/agent-subagent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentSubagentScreen,
  open: AgentSubagentOpenScreen,
  untitled: AgentSubagentUntitledScreen,
  running: AgentSubagentRunningScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions-turns.md",
];

export default defineScreen({
  title: "Agent · Subagent",
  description:
    "Agent — Claude made the edits of Cal's first turn, then handed the check of Home in light and dark to a subagent. Cal opened the finished turn's work: under the step that started it, Ran Agent, the subagent's read-only thread stands folded, with its description and the count of its steps.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "subagent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "open", "untitled", "running"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "open",
      title: "Agent · Subagent · Open",
      description:
        "Agent — Cal opened the subagent's thread: its steps, and then its reply in full. The thread holds no control, because a subagent takes no message.",
      tags: ["product", "canvas", "viewer", "agent", "subagent"],
      props: { state: "open" },
    },
    {
      slug: "untitled",
      title: "Agent · Subagent · No description",
      description:
        "Agent — the runner gave the subagent no description, so its thread's line says Subagent, with the count of its steps.",
      tags: ["product", "canvas", "viewer", "agent", "subagent"],
      props: { state: "untitled" },
    },
    {
      slug: "running",
      title: "Agent · Subagent · Running",
      description:
        "Agent — the turn runs while its subagent checks the screens: the step that started it says Running, and the thread stands open with its steps so far, as a running turn's work does. It folds when it ends.",
      tags: ["product", "canvas", "viewer", "agent", "subagent"],
      props: { state: "running" },
    },
  ],
});
