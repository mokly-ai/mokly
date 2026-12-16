import { defineScreen } from "@mokly/mokly";

import { AgentDraftModelScreen } from "../../../../../../screens/product/viewer/agent-session-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions.md",
  "docs/protocol/cloud/viewer-chrome-agent-model-menu.md",
];

export default defineScreen({
  title: "Agent · New session · Model and effort",
  description:
    "Agent — Cal pressed the model menu in the composer of the draft tab. The menu over it lists his favourites first, each a model then its effort in muted ink, with his choice, Opus 5.5 High, marked, then All models and Effort High, each with an arrow. A draft keeps any model and takes its agent, so no row ends with the glyph of a new session. The next message carries the choice.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "model"],
  render: (_props, { viewport }) => (
    <AgentDraftModelScreen viewport={viewport} />
  ),
});
