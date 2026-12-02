import { defineScreen } from "@mokly/mokly";

import {
  SettingsAgentsConnectApiKeyScreen,
  SettingsAgentsConnectChatGptScreen,
  SettingsAgentsConnectEndpointScreen,
  SettingsAgentsConnectScreen,
} from "../../../../screens/product/settings/agents-connect-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsAgentsConnectScreen,
  "api-key": SettingsAgentsConnectApiKeyScreen,
  endpoint: SettingsAgentsConnectEndpointScreen,
  chatgpt: SettingsAgentsConnectChatGptScreen,
};

export default defineScreen({
  title: "Connect Claude",
  description:
    "Connect Claude — the modal over Cal's Agents pane, with every kind of login and the subscription's form: run claude setup-token, then paste the token. Static controls depict the documented action; no live writes occur.",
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
      state: { enum: ["default", "api-key", "endpoint", "chatgpt"] },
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
    {
      slug: "chatgpt",
      title: "Connect Codex · ChatGPT plan",
      description:
        "Connect Codex — the ChatGPT sign-in: the code that Cal enters on OpenAI's page, while the modal waits for the sign-in.",
      tags: ["product", "folio", "settings", "chatgpt"],
      props: { state: "chatgpt" },
    },
  ],
});
