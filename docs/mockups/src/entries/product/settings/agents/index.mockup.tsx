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
    "Agents — Cal's own logins in the You section: Claude on his subscription and Codex on an API key, each with its menu. His sessions use them first. Under them, the Favourites section lists his four favourites, which the model menu lists first. Static controls depict the documented action; no live writes occur.",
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
      description:
        "Agents — no login of Cal's own yet: Claude and Codex each offer Connect. His favourites stay under them.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Agents · Loading",
      description:
        "Agents — the pane reads Cal's logins, his favourites and the model list together, with one wait: the agents stay as text, and the kind of each login and its control wait. The Favourites section keeps its title and line, and Add a favourite and the list wait.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Agents · Error",
      description:
        "Agents — a read of the logins, the favourites or the model list failed: the pane's one failed read, with the reference and Try again, which reads all three again.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
    {
      slug: "refused",
      title: "Agents · Refused",
      description:
        "Agents — Cal's Claude subscription stopped working, so his Claude turns skip it: Stopped working beside Claude, and Replace, which opens Connect Claude, before the row's menu, or under the kind on a phone. His Codex API key keeps working.",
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
