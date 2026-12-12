import { defineScreen } from "@mokly/mokly";

import {
  AgentDiffFailedScreen,
  AgentDiffLostScreen,
  AgentDiffPausedScreen,
} from "../../../../../../screens/product/viewer/agent-diff-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentDiffPausedScreen,
  lost: AgentDiffLostScreen,
  failed: AgentDiffFailedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent-diffs.md",
  "docs/protocol/cloud/agent-sessions-diffs.md",
];

export default defineScreen({
  title: "Agent · Diff · Sandbox paused",
  description:
    "Agent — the turn's sandbox is paused, so Mokly refused the diff's read. The pill says Paused, and the diff says that the next message resumes the sandbox, in place of its lines, with no control.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "diff", "paused"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "lost", "failed"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "lost",
      title: "Agent · Diff · Sandbox ended",
      description:
        "Agent — the turn's sandbox was lost, as the log says, so its diffs never come back. The diff says so in place of its lines, with no control.",
      tags: ["product", "canvas", "viewer", "agent", "diff", "lost"],
      props: { state: "lost" },
    },
    {
      slug: "failed",
      title: "Agent · Diff · Couldn't load",
      description:
        "Agent — the turn's runner did not answer in time. The diff's read failed: an alert in place of its lines, with Try again, which reads the diff again, and Details with the reference Mokly answered with.",
      tags: ["product", "canvas", "viewer", "agent", "diff", "error"],
      props: { state: "failed" },
    },
  ],
});
