import { defineScreen } from "@mokly/mokly";

import {
  AgentDiffBinaryScreen,
  AgentDiffHunksScreen,
  AgentDiffNoLinesScreen,
  AgentDiffReadingScreen,
} from "../../../../../../screens/product/viewer/agent-diff-screens";
import { AgentDiffScreen } from "../../../../../../screens/product/viewer/agent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentDiffScreen,
  reading: AgentDiffReadingScreen,
  binary: AgentDiffBinaryScreen,
  hunks: AgentDiffHunksScreen,
  "no-lines": AgentDiffNoLinesScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent-diffs.md",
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
      state: { enum: ["default", "reading", "binary", "hunks", "no-lines"] },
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
        "Agent — the read of the diff of home.tsx runs, as at each press that opens it: the diff's frame keeps its path, Reading the diff stands beside it in the place of its counts, and one placeholder bar stands in the place of its lines.",
      tags: ["product", "canvas", "viewer", "agent", "diff", "loading"],
      props: { state: "reading" },
    },
    {
      slug: "binary",
      title: "Agent · Diff · Binary file",
      description:
        "Agent — Cal's second turn copied the brand kit's hero images, whose chips show no counts and are named by the file alone, because the runner counts no lines of a binary file. Under the pressed chip of hero.png, the diff says that it is a binary file, in place of its lines.",
      tags: ["product", "canvas", "viewer", "agent", "diff"],
      props: { state: "binary" },
    },
    {
      slug: "hunks",
      title: "Agent · Diff · Two hunks",
      description:
        "Agent — Cal's second turn gave the footer's two links the primary tone. The edits are far apart in footer.tsx, so its diff has two hunks, and the second one starts with its head, @@ -31,7 +31,7 @@ export function Footer() {, as a quiet line that the counts leave out.",
      tags: ["product", "canvas", "viewer", "agent", "diff"],
      props: { state: "hunks" },
    },
    {
      slug: "no-lines",
      title: "Agent · Diff · No lines",
      description:
        "Agent — the same turn made the screen check runnable, a change that adds and removes no line. The chip of check-screens.sh shows no counts, and its diff says that the change has no lines to show, in place of its lines, with no counts and no control.",
      tags: ["product", "canvas", "viewer", "agent", "diff"],
      props: { state: "no-lines" },
    },
  ],
});
