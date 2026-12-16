import { defineScreen } from "@mokly/mokly";

import {
  SettingsAgentsFavouritesAddScreen,
  SettingsAgentsFavouritesEmptyScreen,
  SettingsAgentsFavouritesFailedScreen,
  SettingsAgentsFavouritesFullScreen,
  SettingsAgentsFavouritesScreen,
} from "../../../../../screens/product/settings/agents-favourites-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsAgentsFavouritesScreen,
  empty: SettingsAgentsFavouritesEmptyScreen,
  add: SettingsAgentsFavouritesAddScreen,
  limit: SettingsAgentsFavouritesFullScreen,
  failed: SettingsAgentsFavouritesFailedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/settings-dialog-agents.md",
  "docs/protocol/cloud/agent-sessions-turns.md",
];

export default defineScreen({
  title: "Agents · Favourites",
  description:
    "Agents — the Favourites section under Logins in Cal's pane: Opus 5.5 High, Opus 5.5 Max, Sonnet 5.5 Medium and GPT-6.2 Sol High, in the order of the model menu. Each row has a handle that moves it, the picker of the favourite and ×, and each change saves at once. Add a favourite adds a model at the end of the list. Static controls depict the documented action; no live writes occur.",
  relatedDocs,
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "add", "limit", "failed"] },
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
      title: "Agents · Favourites · Empty",
      description:
        "Agents — Cal removed every favourite: a muted line in place of the list, and Add a favourite. The model menu then starts with All models.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "add",
      title: "Agents · Favourites · Add a favourite",
      description:
        "Agents — Add a favourite open: every model of the list in one group for each agent, with no efforts. A computer opens it below the button and a phone in a sheet. A pick adds the model at the end of the list at the default effort, or at the nearest effort that no favourite holds, and saves at once.",
      tags: ["product", "folio", "settings", "menu"],
      props: { state: "add" },
    },
    {
      slug: "limit",
      title: "Agents · Favourites · Five favourites",
      description:
        "Agents — the list holds five favourites, the most that the model menu shows: Add a favourite is off, and a muted line says to remove one to add another.",
      tags: ["product", "folio", "settings", "limit"],
      props: { state: "limit" },
    },
    {
      slug: "failed",
      title: "Agents · Favourites · Not saved",
      description:
        "Agents — a move that the account did not save: the section keeps the saved list, with the cause above it and Details beneath it. A later move, removal or pick saves the list again.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "failed" },
    },
  ],
});
