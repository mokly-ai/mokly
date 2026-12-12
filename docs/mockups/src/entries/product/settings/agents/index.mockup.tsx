import { defineScreen } from "@mokly/mokly";

import {
  SettingsAgentsEmptyScreen,
  SettingsAgentsErrorScreen,
  SettingsAgentsLoadingScreen,
  SettingsAgentsRefusedScreen,
  SettingsAgentsScreen,
} from "../../../../screens/product/settings/agents-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsAgentsScreen,
  empty: SettingsAgentsEmptyScreen,
  loading: SettingsAgentsLoadingScreen,
  error: SettingsAgentsErrorScreen,
  refused: SettingsAgentsRefusedScreen,
};

export default defineScreen({
  title: "Agents",
  description:
    "Agents — Cal's own login in the You section: Claude on his subscription, with its menu. His sessions use it first. Static controls depict the documented action; no live writes occur.",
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
      state: { enum: ["default", "empty", "loading", "error", "refused"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Agents · Empty",
      description: "Agents — no login of Cal's own yet: Claude offers Connect.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Agents · Loading",
      description:
        "Agents — the logins load: the agents stay as text, and the kind of each login and its control wait.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Agents · Error",
      description:
        "Agents — the logins couldn’t load, with the reference and Try again.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
    {
      slug: "refused",
      title: "Agents · Refused",
      description:
        "Agents — Cal's Claude subscription stopped working, so his turns skip it: Stopped working beside Claude, and Replace, which opens Connect Claude, before the row's menu, or under the kind on a phone.",
      relatedDocs: [
        "docs/protocol/cloud/product-mockups.md",
        "docs/protocol/cloud/settings-dialog.md",
        "docs/protocol/cloud/agent-logins.md",
      ],
      tags: ["product", "folio", "settings", "refused"],
      props: { state: "refused" },
    },
  ],
});
