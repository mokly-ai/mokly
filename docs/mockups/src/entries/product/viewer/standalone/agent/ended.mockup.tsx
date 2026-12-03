import { defineScreen } from "@mokly/mokly";

import {
  AgentEndedIdleScreen,
  AgentEndedOwnerScreen,
  AgentEndedScreen,
} from "../../../../../screens/product/viewer/agent-end-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentEndedScreen,
  idle: AgentEndedIdleScreen,
  owner: AgentEndedOwnerScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/agent-sessions.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
];

export default defineScreen({
  title: "Agent · Ended",
  description:
    "Agent — Cal ended his session with End session. The log keeps the turn and its change, the notice offers a new session, and Publish still commits the change. The session's screens went with its sandbox, so the stage shows the publication.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "ended"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "idle", "owner"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "idle",
      title: "Agent · Ended unused",
      description:
        "Agent — the session ended after 30 minutes with no turn and no one in its panel. The notice says so, and Publish still commits the change.",
      tags: ["product", "canvas", "viewer", "agent", "idle"],
      props: { state: "idle" },
    },
    {
      slug: "owner",
      title: "Agent · Ended by an owner",
      description:
        "Agent — Alex reads his session after Cal, an owner, ended it. The notice names Cal, and Alex can still publish the change.",
      tags: ["product", "canvas", "viewer", "agent", "owner"],
      props: { state: "owner" },
    },
  ],
});
