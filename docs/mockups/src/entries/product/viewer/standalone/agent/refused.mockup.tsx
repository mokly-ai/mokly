import { defineScreen } from "@mokly/mokly";

import {
  AgentRefusedScreen,
  AgentRefusedWorkspaceScreen,
} from "../../../../../screens/product/viewer/agent-refused-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentRefusedScreen,
  workspace: AgentRefusedWorkspaceScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-logins.md",
];

export default defineScreen({
  title: "Agent · Refused login",
  description:
    "Agent — Cal's turn skipped his refused Claude subscription and ran on the workspace's API key, so no credit line shows. The line over the composer says that his Claude login stopped working, with Replace, which opens his Agents pane.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "refused"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "workspace"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "workspace",
      title: "Agent · Refused workspace login",
      description:
        "Agent — Alex, an admin with no login of his own, after his turn in his own session, which skipped the workspace's refused API key and ran on Mokly credits. The line says that the workspace's Claude login stopped working, with no Replace, over the credit line.",
      tags: ["product", "canvas", "viewer", "agent", "workspace"],
      props: { state: "workspace" },
    },
  ],
});
