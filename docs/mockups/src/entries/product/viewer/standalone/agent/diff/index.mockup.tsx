import { defineScreen } from "@mokly/mokly";

import {
  AgentDiffBinaryScreen,
  AgentDiffReadingScreen,
} from "../../../../../../screens/product/viewer/agent-diff-screens";
import { AgentDiffScreen } from "../../../../../../screens/product/viewer/agent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentDiffScreen,
  reading: AgentDiffReadingScreen,
  binary: AgentDiffBinaryScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions-diffs.md",
];

export default defineScreen({
  title: "Agent · Open diff",
  description:
    "Agent — Cal pressed the chip of home.tsx at the foot of his finished turn: the file's diff shows inline, under the turn, with its path and its counts over its lines, an added line on the signal tint and a removed one on the danger tint. A press on the pressed chip closes it.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "diff"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "reading", "binary"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "reading",
      title: "Agent · Diff · Reading",
      description:
        "Agent — the read of the diff of home.tsx runs, as at each press that opens it: the diff's frame keeps its path, its counts wait as a bar, and Reading the diff stands in the place of its lines.",
      tags: ["product", "canvas", "viewer", "agent", "diff", "loading"],
      props: { state: "reading" },
    },
    {
      slug: "binary",
      title: "Agent · Diff · Binary file",
      description:
        "Agent — Cal's second turn copied the brand kit's hero images, whose chips say +0 −0, because the runner counts no lines of a binary file. Under the pressed chip of hero.png, the diff says that it is a binary file, in place of its lines.",
      tags: ["product", "canvas", "viewer", "agent", "diff"],
      props: { state: "binary" },
    },
  ],
});
