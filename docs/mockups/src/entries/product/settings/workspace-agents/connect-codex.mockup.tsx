import { defineScreen } from "@mokly/mokly";

import {
  SettingsWorkspaceAgentsConnectCodexEndpointScreen,
  SettingsWorkspaceAgentsConnectCodexScreen,
} from "../../../../screens/product/settings/agents-codex-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsWorkspaceAgentsConnectCodexScreen,
  endpoint: SettingsWorkspaceAgentsConnectCodexEndpointScreen,
};

export default defineScreen({
  title: "Connect Codex for the workspace",
  description:
    "Connect Codex — the modal over Mokly Team's Agents pane, which offers Codex an API key or an own endpoint, with the API key's form: an API key of Mokly Team's OpenAI account, with the link that makes one. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "endpoint"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "endpoint",
      title: "Connect Codex for the workspace · Own endpoint",
      description:
        "Connect Codex — an own endpoint that serves the OpenAI Responses API: its address and its key.",
      tags: ["product", "folio", "settings", "endpoint"],
      props: { state: "endpoint" },
    },
  ],
});
