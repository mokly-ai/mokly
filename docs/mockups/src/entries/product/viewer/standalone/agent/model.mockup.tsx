import { defineScreen } from "@mokly/mokly";

import {
  AgentModelAllScreen,
  AgentModelDraftScreen,
  AgentModelEffortScreen,
  AgentModelNoFavouritesScreen,
  AgentModelScreen,
} from "../../../../../screens/product/viewer/agent-model-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentModelScreen,
  "all-models": AgentModelAllScreen,
  effort: AgentModelEffortScreen,
  "no-favourites": AgentModelNoFavouritesScreen,
  draft: AgentModelDraftScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions-turns.md",
];

export default defineScreen({
  title: "Agent · Model menu",
  description:
    "Agent — Cal opened the model menu of his Claude session after its first turn. His favourites come first with no heading, each a model then its effort in muted ink, and Opus 5.5 High, his current choice, is marked. GPT-6.2 Sol High is a Codex model, so it ends with the glyph of a new session: a session keeps its agent, so the pick opens a new Codex session with the draft. Then All models and Effort High, each with an arrow. Favourites are set in the Agents pane.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "model"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "all-models", "effort", "no-favourites", "draft"],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "all-models",
      title: "Agent · Model menu · All models",
      description:
        "Agent — All models open: every model of the list in one group for each agent, Claude, then Codex, Opus 5.5 marked. Each Codex model ends with the glyph of a new session. On a computer the submenu opens beside the menu; on a phone it takes the menu's place, with Back at its top.",
      tags: ["product", "canvas", "viewer", "agent", "model"],
      props: { state: "all-models" },
    },
    {
      slug: "effort",
      title: "Agent · Model menu · Effort",
      description:
        "Agent — Effort open: the efforts of Opus 5.5, Low to Max, High marked. A pick changes the effort of the current choice only, so after it the menu can mark no favourite.",
      tags: ["product", "canvas", "viewer", "agent", "model"],
      props: { state: "effort" },
    },
    {
      slug: "no-favourites",
      title: "Agent · Model menu · No favourites",
      description:
        "Agent — Cal removed every favourite, so the menu starts with All models, then Effort. It keeps the same short shape however many models the list holds.",
      tags: ["product", "canvas", "viewer", "agent", "model"],
      props: { state: "no-favourites" },
    },
    {
      slug: "draft",
      title: "Agent · Model menu · Draft",
      description:
        "Agent — the same menu in a draft tab, which has no message yet. A draft keeps any model and takes its agent, so no row ends with the glyph of a new session.",
      tags: ["product", "canvas", "viewer", "agent", "model"],
      props: { state: "draft" },
    },
  ],
});
