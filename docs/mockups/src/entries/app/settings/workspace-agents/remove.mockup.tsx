import { defineScreen } from "@mokly/mokly";

import {
  SettingsWorkspaceAgentsRemoveLoadingScreen,
  SettingsWorkspaceAgentsRemoveScreen,
} from "../../../../screens/product/settings/agents-remove";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsWorkspaceAgentsRemoveScreen,
  loading: SettingsWorkspaceAgentsRemoveLoadingScreen,
};

export default defineScreen({
  title: "Remove the workspace's Claude login",
  description:
    "Remove the workspace's Claude login — the question asked over Mokly Team's Claude row, from its menu's Remove, read by Cal, an owner, naming the turns that stop. Static controls depict the documented action; no live writes occur.",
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
      title: "Remove the workspace's Claude login · Working",
      description:
        "Remove the workspace's Claude login — the write in flight: Remove is busy with Removing…, Cancel waits disabled, and screen readers hear Removing Claude login. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
  ],
});
