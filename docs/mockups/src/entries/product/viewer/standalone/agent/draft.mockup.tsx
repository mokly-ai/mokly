import { defineScreen } from "@mokly/mokly";

import {
  AgentDraftAttachScreen,
  AgentDraftModelScreen,
  AgentDraftScreen,
} from "../../../../../screens/product/viewer/agent-session-screens";
import { AgentDraftSpentScreen } from "../../../../../screens/product/viewer/agent-spent-screens";
import { AgentDraftSignInScreen } from "../../../../../screens/product/viewer/agent-wait-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentDraftScreen,
  attach: AgentDraftAttachScreen,
  model: AgentDraftModelScreen,
  spent: AgentDraftSpentScreen,
  "sign-in": AgentDraftSignInScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Agent · New session",
  description:
    "Agent — the + at the end of the tab row opened a draft tab, Untitled, after the branch's other tabs. Its first message starts a session on the same branch, in the same sandbox as the branch's other sessions.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "draft"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "attach", "model", "spent", "sign-in"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "attach",
      title: "Agent · New session · Attach files",
      description:
        "Agent — Cal pressed the attach clip in the composer of the draft tab. A small popover over the clip says Coming soon, and the clip attaches nothing.",
      tags: ["product", "canvas", "viewer", "agent", "attach"],
      props: { state: "attach" },
    },
    {
      slug: "model",
      title: "Agent · New session · Model and effort",
      description:
        "Agent — Cal pressed the model menu in the composer of the draft tab. The menu over it lists the models, Opus, Sonnet and Haiku, then the efforts, Low, Medium, High, Extra high and Max, with his choice, Opus at High, marked. A pick changes its part of the choice and closes the menu, and the next message carries both.",
      tags: ["product", "canvas", "viewer", "agent", "model"],
      props: { state: "model" },
    },
    {
      slug: "spent",
      title: "Agent · New session · Session minutes spent",
      description:
        "Agent — Cal opened a draft tab while his Team workspace gets no new sandbox time. The sandbox is paused, so the pill says Paused, and the spent notice with Open billing stands in the composer's place before any send.",
      tags: ["product", "canvas", "viewer", "agent", "spent"],
      props: { state: "spent" },
    },
    {
      slug: "sign-in",
      title: "Agent · New session · Sign in with GitHub again",
      description:
        "Agent — Cal opened a draft tab while Mokly cannot use his GitHub token. The sign-in notice takes the composer's place, and the branch line offers no Open pull request.",
      tags: ["product", "canvas", "viewer", "agent", "sign-in"],
      props: { state: "sign-in" },
    },
  ],
});
