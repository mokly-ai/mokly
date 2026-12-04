import { defineScreen } from "@mokly/mokly";

import {
  AgentNewBranchListScreen,
  AgentNewBranchScreen,
} from "../../../../../screens/product/viewer/agent-new-branch";

/** The named screen component that each state draws. */
const screens = {
  default: AgentNewBranchScreen,
  "start-from": AgentNewBranchListScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New branch",
  description:
    "Agent — the + beside the branch selector opened the New branch dialog over the viewer: the branch control on calummoore/sydney-v1, the new branch calummoore/lisbon-7k2q and the project in its top row, Cal's first message, and the attach clip, the model menu and Create in its foot. Create makes the branch and starts its sandbox.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "new-branch"],
  useCasePaths: ["flows/product-agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "start-from"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "start-from",
      title: "Agent · New branch · Start from",
      description:
        "Agent — the branch control opened its Start from list: the search field, the shown branch with This branch and its check, main with Default, and the other branches by their last change.",
      tags: ["product", "canvas", "viewer", "agent", "start-from"],
      props: { state: "start-from" },
    },
  ],
});
