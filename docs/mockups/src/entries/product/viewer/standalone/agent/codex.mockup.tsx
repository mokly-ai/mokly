import { defineScreen } from "@mokly/mokly";

import {
  AgentCodexFailedScreen,
  AgentCodexNoLoginScreen,
  AgentCodexRefusedScreen,
  AgentCodexScreen,
  AgentCodexWorkspaceScreen,
} from "../../../../../screens/product/viewer/agent-codex-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentCodexScreen,
  failed: AgentCodexFailedScreen,
  refused: AgentCodexRefusedScreen,
  workspace: AgentCodexWorkspaceScreen,
  "no-login": AgentCodexNoLoginScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-logins.md",
];

export default defineScreen({
  title: "Agent · Codex",
  description:
    "Agent — Cal's session on Codex after a finished turn: the log names Codex, and the composer's field says Message Codex. Every other drawing of the Agent tab is the same for Claude and Codex but the name. The composer's face keeps today's Opus High until the app reads the model list; the Model menu and the Codex draft drawings show the faces of the list, such as GPT-6.2 Sol High.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "failed", "refused", "workspace", "no-login"],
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
      slug: "failed",
      title: "Agent · Codex · Turn failed",
      description:
        "Agent — the first Codex turn failed after its reads: Codex couldn’t finish this turn, with Try again and the runner's message in Details.",
      tags: ["product", "canvas", "viewer", "agent", "error"],
      props: { state: "failed" },
    },
    {
      slug: "refused",
      title: "Agent · Codex · Refused login",
      description:
        "Agent — Cal's Codex turn skipped his refused Codex API key and ran on the workspace's Codex endpoint. The line over the composer says that his Codex login stopped working, with Replace, which opens his Agents pane on that login.",
      tags: ["product", "canvas", "viewer", "agent", "refused"],
      props: { state: "refused" },
    },
    {
      slug: "workspace",
      title: "Agent · Codex · Refused workspace login",
      description:
        "Agent — Alex, an admin with no Codex login of his own, in his own Codex session: the provider refused the workspace's Codex endpoint, so his last turn failed. The line says that the workspace's Codex login stopped working, with no Replace. Mokly credits do not serve Codex, so no credit line shows, and his next message gets the no-login notice.",
      tags: ["product", "canvas", "viewer", "agent", "workspace"],
      props: { state: "workspace" },
    },
    {
      slug: "no-login",
      title: "Agent · Codex · No login",
      description:
        "Agent — no Codex login can run Cal's next message: he has none of his own, and the workspace has none. The notice offers Connect Codex alone, which opens his Agents pane, and no line of Mokly credits, because they serve Claude alone.",
      tags: ["product", "canvas", "viewer", "agent", "no-login"],
      props: { state: "no-login" },
    },
  ],
});
