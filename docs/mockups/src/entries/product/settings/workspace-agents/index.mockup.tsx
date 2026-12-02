import { defineScreen } from "@mokly/mokly";

import {
  SettingsWorkspaceAgentsEmptyScreen,
  SettingsWorkspaceAgentsErrorScreen,
  SettingsWorkspaceAgentsLoadingScreen,
  SettingsWorkspaceAgentsScreen,
} from "../../../../screens/product/settings/agents-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsWorkspaceAgentsScreen,
  empty: SettingsWorkspaceAgentsEmptyScreen,
  loading: SettingsWorkspaceAgentsLoadingScreen,
  error: SettingsWorkspaceAgentsErrorScreen,
};

export default defineScreen({
  title: "Workspace agents",
  description:
    "Agents — Mokly Team's logins in the Workspace section, which members without a login of their own use: Claude on an API key, with its menu, and Codex with Connect. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "empty", "loading", "error"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Workspace agents · Empty",
      description:
        "Agents — the workspace has no login yet: Claude and Codex each offer Connect.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Workspace agents · Loading",
      description:
        "Agents — the workspace's logins load: the agents stay as text, and the kind of each login and its control wait.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Workspace agents · Error",
      description:
        "Agents — the workspace's logins couldn’t load, with the reference and Try again.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
  ],
});
