import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsFavouritesFailedEmptyScreen } from "../../../../../screens/product/settings/agents-favourites-screens";

export default defineScreen({
  title: "Agents · Favourites · First favourite not saved",
  description:
    "Agents — Cal had no favourite and added Opus 5.5, and the account did not save it: the line in place of the list stays, with the cause above it and Details beneath it. A later pick of Add a favourite saves the list again.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog-agents.md",
  ],
  tags: ["product", "folio", "settings", "error"],
  render: (_props, { viewport }) => (
    <SettingsAgentsFavouritesFailedEmptyScreen viewport={viewport} />
  ),
});
