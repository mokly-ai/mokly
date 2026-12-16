import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsFavouritesPickerScreen } from "../../../../../screens/product/settings/agents-favourites-screens";

export default defineScreen({
  title: "Agents · Favourites · Picker",
  description:
    "Agents — the picker of GPT-6.2 Sol High open below its row: the model menu with no favourites, All models then Effort High, because the row sets one favourite. A pick changes this favourite and saves the list at once.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog-agents.md",
  ],
  tags: ["product", "folio", "settings", "menu"],
  render: (_props, { viewport }) => (
    <SettingsAgentsFavouritesPickerScreen viewport={viewport} />
  ),
});
