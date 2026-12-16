import { defineScreen } from "@mokly/mokly";

import {
  LocalAgentApiKeyScreen,
  LocalAgentMissingScreen,
  LocalAgentScreen,
  LocalAgentSignedOutScreen,
} from "../../../../../screens/product/viewer/local-agent-screens";

/** The named screen component that each state draws. */
const screens = {
  default: LocalAgentScreen,
  "claude-signed-out": LocalAgentSignedOutScreen,
  "api-key": LocalAgentApiKeyScreen,
  "claude-missing": LocalAgentMissingScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-app.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Local · Agent",
  description:
    "Local Agent tab — Cal's session in his checkout while its turn runs, titled by its first message. The tab row stands alone, because the pill names the branch. The line over the composer names the Claude login that the claude command reports. No credit line, Team card or sandbox step shows.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "mac-app", "local", "agent", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "claude-signed-out", "api-key", "claude-missing"],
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
      slug: "claude-signed-out",
      title: "Local · Agent · Claude signed out",
      description:
        "Local Agent tab — the claude command is signed out: in place of the composer and the start place picker, the notice says to run claude /login in a terminal, with Try again.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "agent",
        "claude-signed-out",
      ],
      props: { state: "claude-signed-out" },
    },
    {
      slug: "api-key",
      title: "Local · Agent · API key",
      description:
        "Local Agent tab — Cal's environment holds an API key, which claude uses: the line over the composer says that it bills per use.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "agent",
        "api-key",
      ],
      props: { state: "api-key" },
    },
    {
      slug: "claude-missing",
      title: "Local · Agent tab · Claude missing",
      description:
        "Agent tab — the host finds no claude on Cal's computer, so a notice in the composer's place says to install or update Claude Code, with Try again, which asks the host again.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "agent",
        "claude-missing",
      ],
      props: { state: "claude-missing" },
    },
  ],
});
