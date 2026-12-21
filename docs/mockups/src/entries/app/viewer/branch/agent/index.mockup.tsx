import { defineScreen } from "@mokly/mokly";

import {
  AgentEmptyScreen,
  AgentErrorScreen,
  AgentLoadingScreen,
  AgentScreen,
  AgentWorkingScreen,
} from "../../../../../screens/product/viewer/agent-screens";
import { AgentReplyScreen } from "../../../../../screens/product/viewer/agent-reply-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentScreen,
  empty: AgentEmptyScreen,
  loading: AgentLoadingScreen,
  error: AgentErrorScreen,
  working: AgentWorkingScreen,
  reply: AgentReplyScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/viewer-chrome-agent-replies.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent",
  description:
    "Agent — Cal's agent branch calummoore/hero-primary-button-7k2q after a finished turn, on the Agent tab of the right panel: his session's tab beside Alex's, the branch line with 1 commit and Open pull request, his message, Claude's work folded into one line, the reply, the turn's time and a chip for each changed file. The pill and the stage say Live.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "default"],
  useCasePaths: ["app/flows/agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "empty", "loading", "error", "working", "reply"],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Agent · Draft on main",
      description:
        "Agent — main is a branch that Mokly did not make, so the Agent tab has no sessions: a draft, with the line that the first message starts a new branch from main.",
      tags: ["product", "canvas", "viewer", "agent", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Agent · Starting the sandbox",
      description:
        "Agent — Create made the branch, and its sandbox starts: the steps in the log, the pill says Starting, and the stage keeps the start branch's screens, dimmed, under their note. The composer stays ready.",
      tags: ["product", "canvas", "viewer", "agent", "loading"],
      useCasePaths: ["app/flows/agent"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Agent · Turn failed",
      description:
        "Agent — the first turn failed after its reads. The log says so, with Try again and the runner's message in Details.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "error" },
    },
    {
      slug: "working",
      title: "Agent · Working",
      description:
        "Agent — the first turn runs: its group is open with the tool calls so far, Working with the time, and Stop beside Send. A message now steers the turn.",
      tags: ["product", "canvas", "viewer", "agent", "working"],
      useCasePaths: ["app/flows/agent"],
      props: { state: "working" },
    },
    {
      slug: "reply",
      title: "Agent · Markdown reply",
      description:
        "Agent — Cal asked what changed and how to check it, and Claude answered in Markdown with no tool call: a heading, a strong lead line, points with names in code chips, numbered steps, a table and a code block, each drawn as its mark rather than its text.",
      tags: ["product", "canvas", "viewer", "agent", "reply"],
      props: { state: "reply" },
    },
  ],
});
