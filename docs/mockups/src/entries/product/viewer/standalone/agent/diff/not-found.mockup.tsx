import { defineScreen } from "@mokly/mokly";

import {
  AgentDiffNotFoundScreen,
  AgentDiffTooLargeScreen,
  AgentDiffUnavailableScreen,
} from "../../../../../../screens/product/viewer/agent-diff-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentDiffNotFoundScreen,
  unavailable: AgentDiffUnavailableScreen,
  "too-large": AgentDiffTooLargeScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent-diffs.md",
  "docs/protocol/cloud/agent-sessions-diffs.md",
];

export default defineScreen({
  title: "Agent · Diff · Not on the branch",
  description:
    "Agent — the runner answered that home.tsx is no longer on the branch, as after a later edit of Alex's session in the same sandbox removed it. The diff says so in place of its lines, with no counts and no control: the next press on the chip reads it again.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "diff"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "unavailable", "too-large"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "unavailable",
      title: "Agent · Diff · Unreadable",
      description:
        "Agent — the runner answered that it could not read home.tsx. The diff says that the sandbox couldn't read the file, in place of its lines.",
      tags: ["product", "canvas", "viewer", "agent", "diff"],
      props: { state: "unavailable" },
    },
    {
      slug: "too-large",
      title: "Agent · Diff · Too large",
      description:
        "Agent — the diff of the second turn's larger hero image passes the size that a diff read holds. Under the pressed chip of hero@2x.png, the diff says that it is too large to show.",
      tags: ["product", "canvas", "viewer", "agent", "diff"],
      props: { state: "too-large" },
    },
  ],
});
