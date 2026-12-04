import { defineScreen } from "@mokly/mokly";

import {
  SettingsAgentsConnectApiKeyScreen,
  SettingsAgentsConnectEndpointScreen,
  SettingsAgentsConnectScreen,
} from "../../../../screens/product/settings/agents-connect-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsAgentsConnectScreen,
  "api-key": SettingsAgentsConnectApiKeyScreen,
  endpoint: SettingsAgentsConnectEndpointScreen,
};

export default defineScreen({
  title: "Connect Claude",
  description:
    "Connect Claude — the modal over Cal's Agents pane, with the three kinds of login that it offers, a subscription token, an API key and an own endpoint, and the subscription's form: run claude setup-token, then paste the token. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "api-key", "endpoint"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "api-key",
      title: "Connect Claude · API key",
      description:
        "Connect Claude — an API key of Cal's Anthropic account, with the link that makes one.",
      tags: ["product", "folio", "settings", "api-key"],
      props: { state: "api-key" },
    },
    {
      slug: "endpoint",
      title: "Connect Claude · Own endpoint",
      description:
        "Connect Claude — an own endpoint that serves the Anthropic Messages API: its address and its key.",
      tags: ["product", "folio", "settings", "endpoint"],
      props: { state: "endpoint" },
    },
  ],
});
