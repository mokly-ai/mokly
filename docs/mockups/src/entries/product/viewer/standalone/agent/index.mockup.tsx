import { defineScreen } from "@mokly/mokly";

import {
  AgentEmptyScreen,
  AgentErrorScreen,
  AgentLoadingScreen,
  AgentScreen,
  AgentWorkingScreen,
} from "../../../../../screens/product/viewer/agent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentScreen,
  empty: AgentEmptyScreen,
  loading: AgentLoadingScreen,
  error: AgentErrorScreen,
  working: AgentWorkingScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent",
  description:
    "Agent — Cal's session after a turn, on the Agent tab of the right panel: his message about the hero's button, Claude's steps, a diff for each changed file and the reply, with Publish ready. The stage shows the session's screens.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "default"],
  useCasePaths: ["flows/product-agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "working"] },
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
      title: "Agent · No session",
      description:
        "Agent — Agent in the bar opened the right panel on the Agent tab, or its sheet on a phone, and no session is open on the branch: the choice of agent and Start session, and Alex's session to follow.",
      tags: ["product", "canvas", "viewer", "agent", "empty"],
      useCasePaths: ["flows/product-agent"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Agent · Starting",
      description:
        "Agent — the session starts. The panel names the step that runs, the composer waits, and the stage keeps the publication.",
      tags: ["product", "canvas", "viewer", "agent", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Agent · Turn failed",
      description:
        "Agent — a turn failed after its first step. The log says so, with Try again and the reference in Details.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "error" },
    },
    {
      slug: "working",
      title: "Agent · Working",
      description:
        "Agent — a turn runs: the steps so far, the reply as it streams, and Stop in Send's place. A message now steers the turn.",
      tags: ["product", "canvas", "viewer", "agent", "working"],
      useCasePaths: ["flows/product-agent"],
      props: { state: "working" },
    },
  ],
});
