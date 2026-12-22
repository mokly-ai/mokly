import { defineScreen } from "@mokly/mokly";

import {
  AgentNewBranchFailedScreen,
  AgentNewBranchReadingScreen,
  AgentNewBranchSearchScreen,
} from "../../../../../../screens/product/viewer/agent-new-branch-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentNewBranchReadingScreen,
  search: AgentNewBranchSearchScreen,
  failed: AgentNewBranchFailedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
  "docs/protocol/cloud/folio-chrome.md",
];

export default defineScreen({
  title: "Agent · New branch · Reading the branches",
  description:
    "Agent — the New branch dialog right after it opened, while it reads the new branch's name and the branches to start from. The branch control and the name wait as placeholders, and Create waits until both are known. Cal's message stays in the field, which he can edit meanwhile.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "loading"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "search", "failed"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "search",
      title: "Agent · New branch · Searching the branches",
      description:
        "Agent — Cal typed sydney in the Start from list's search, and the list reads the branches that match. One placeholder row stands under the search, which keeps the focus and his text.",
      tags: ["product", "canvas", "viewer", "agent", "start-from"],
      props: { state: "search" },
    },
    {
      slug: "failed",
      title: "Agent · New branch · Branches couldn’t load",
      description:
        "Agent — the Start from list couldn’t read the branches. The branch control says Start from, the list says The branches couldn’t load, and Try again is its one row, ready for Enter in the search. Create waits until a branch to start from is known.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "failed" },
    },
  ],
});
