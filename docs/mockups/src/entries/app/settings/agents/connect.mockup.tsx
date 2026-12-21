import { defineScreen } from "@mokly/mokly";

import {
  SettingsAgentsConnectApiKeyScreen,
  SettingsAgentsConnectEndpointScreen,
  SettingsAgentsConnectErrorScreen,
  SettingsAgentsConnectLoadingScreen,
  SettingsAgentsConnectScreen,
} from "../../../../screens/product/settings/agents-connect-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsAgentsConnectScreen,
  loading: SettingsAgentsConnectLoadingScreen,
  error: SettingsAgentsConnectErrorScreen,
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
      state: { enum: ["default", "loading", "error", "api-key", "endpoint"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "loading",
      title: "Connect Claude · Working",
      description:
        "Connect Claude — the write in flight: Connect is busy with Connecting…, the pasted token waits in its disabled field, the kinds of login and Cancel wait disabled, and screen readers hear Connecting Claude. Static controls depict the documented action; no live writes occur.",
      relatedDocs: [
        "docs/protocol/cloud/product-mockups.md",
        "docs/protocol/cloud/settings-dialog.md",
        "docs/protocol/cloud/settings-dialog-states.md",
      ],
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Connect Claude · Refused",
      description:
        "Connect Claude — the write refused while Mokly was busy: the cause above Connect, which reads Try again, and the reference beneath it in Details. The pasted token stays in its field. Static controls depict the documented action; no live writes occur.",
      relatedDocs: [
        "docs/protocol/cloud/product-mockups.md",
        "docs/protocol/cloud/settings-dialog.md",
        "docs/protocol/cloud/settings-dialog-states.md",
      ],
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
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
