import { defineScreen } from "@mokly/mokly";

import {
  SettingsAgentsRemoveLoadingScreen,
  SettingsAgentsRemoveScreen,
} from "../../../../screens/product/settings/agents-remove";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsAgentsRemoveScreen,
  loading: SettingsAgentsRemoveLoadingScreen,
};

export default defineScreen({
  title: "Remove your Claude login",
  description:
    "Remove your Claude login — the question asked over Cal's Claude row, from its menu's Remove, naming the turns that stop. Static controls depict the documented action; no live writes occur.",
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
    properties: { state: { enum: ["default", "loading"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "loading",
      title: "Remove your Claude login · Working",
      description:
        "Remove your Claude login — the write in flight: Remove is busy with Removing…, Cancel waits disabled, and screen readers hear Removing Claude login. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
  ],
});
