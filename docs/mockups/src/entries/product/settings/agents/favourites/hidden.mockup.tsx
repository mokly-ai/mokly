import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsFavouritesHiddenScreen } from "../../../../../screens/product/settings/agents-favourites-screens";

export default defineScreen({
  title: "Agents · Favourites · Hidden from the menu",
  description:
    "Agents — the deployment's model list no longer holds Opus 5.1, so Cal's old favourite at Max stays saved and the model menu leaves it out. Its row is greyed, with a muted line under it that names the model ID claude-opus-5-1 as code. Its handle, its greyed picker and × still work, so a pick of a listed model shows the favourite in the menu again. His other favourites look as usual.",
  relatedDocs: [
    "docs/protocol/cloud/agent-models.md",
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog-agents.md",
  ],
  tags: ["product", "folio", "settings", "status"],
  render: (_props, { viewport }) => (
    <SettingsAgentsFavouritesHiddenScreen viewport={viewport} />
  ),
});
