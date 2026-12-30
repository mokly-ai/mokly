import { defineScreen } from "@mokly/mokly";

import {
  AgentSignInReaderScreen,
  AgentSignInScreen,
} from "../../../../../screens/product/viewer/agent-wait-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentSignInScreen,
  reader: AgentSignInReaderScreen,
};

export default defineScreen({
  title: "Agent · Sign in with GitHub again",
  description:
    "Agent — Mokly holds no GitHub token of Cal's that a turn can use, or can no longer refresh it. The Threads panel keeps its +, the Agent tab stays, the branch line offers no Open pull request, and the notice in the composer's place says that his GitHub sign-in has ended, with Sign in with GitHub.",
  tags: ["product", "canvas", "viewer", "agent", "sign-in"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "reader"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "reader",
      title: "Agent · Sign in with GitHub again · Another member's session",
      description:
        "Agent — the same token while Cal reads Alex's session, which only Alex runs. The sign-in notice stands over the line that says Alex runs this session, because Cal still adds sessions and opens the pull request with his own token.",
      tags: ["product", "canvas", "viewer", "agent", "reader"],
      props: { state: "reader" },
    },
  ],
});
