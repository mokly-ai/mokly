import { defineScreen } from "@mokly/mokly";

import {
  AgentNewBranchAttachScreen,
  AgentNewBranchListScreen,
  AgentNewBranchScreen,
  AgentNewBranchSignInScreen,
  AgentNewBranchSpentScreen,
} from "../../../../../../screens/product/viewer/agent-new-branch";

/** The named screen component that each state draws. */
const screens = {
  default: AgentNewBranchScreen,
  "start-from": AgentNewBranchListScreen,
  attach: AgentNewBranchAttachScreen,
  spent: AgentNewBranchSpentScreen,
  "sign-in": AgentNewBranchSignInScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/viewer-chrome-new-branch.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New branch",
  description:
    "Agent — the + beside the branch selector opened the New branch dialog over the viewer: the branch control on calummoore/sydney-v1, the new branch calummoore/lisbon-7k2q and the project in its top row, Cal's first message, and the attach clip, the model menu and Create in its foot. The clip attaches nothing, and Create makes the branch and starts its sandbox.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "new-branch"],
  useCasePaths: ["flows/product-agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "start-from", "attach", "spent", "sign-in"],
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
      slug: "start-from",
      title: "Agent · New branch · Start from",
      description:
        "Agent — the branch control opened its Start from list: the search field, the shown branch with This branch and its check, main with Default, and the other branches by their newest commit.",
      tags: ["product", "canvas", "viewer", "agent", "start-from"],
      props: { state: "start-from" },
    },
    {
      slug: "attach",
      title: "Agent · New branch · Attach files",
      description:
        "Agent — Cal pressed the attach clip in the dialog's foot. A small popover over the clip says Coming soon, and the clip attaches nothing.",
      tags: ["product", "canvas", "viewer", "agent", "attach"],
      props: { state: "attach" },
    },
    {
      slug: "spent",
      title: "Agent · New branch · Session minutes spent",
      description:
        "Agent — Cal opened the New branch dialog while his Team workspace gets no new sandbox time. The top row stays, and the spent notice with Open billing stands where the message field and the foot would stand, so no message can be sent.",
      tags: ["product", "canvas", "viewer", "agent", "spent"],
      props: { state: "spent" },
    },
    {
      slug: "sign-in",
      title: "Agent · New branch · Sign in with GitHub again",
      description:
        "Agent — Cal opened the New branch dialog while Mokly cannot use his GitHub token. The top row stays, and the sign-in notice stands where the message field and the foot would stand, as it does in the Agent tab.",
      tags: ["product", "canvas", "viewer", "agent", "sign-in"],
      props: { state: "sign-in" },
    },
  ],
});
