import { defineScreen } from "@mokly/mokly";

import {
  SettingsWorkspaceAgentsConnectEndpointScreen,
  SettingsWorkspaceAgentsConnectScreen,
} from "../../../../screens/product/settings/agents-connect-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsWorkspaceAgentsConnectScreen,
  endpoint: SettingsWorkspaceAgentsConnectEndpointScreen,
};

export default defineScreen({
  title: "Connect Codex for the workspace",
  description:
    "Connect Codex — the modal over Mokly Team's Agents pane, which offers an API key or an own endpoint, with the API key's form. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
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
        "Connect Codex — the workspace's own endpoint that serves the OpenAI Responses API: its address and its key.",
      tags: ["product", "folio", "settings", "endpoint"],
      props: { state: "endpoint" },
    },
  ],
});
