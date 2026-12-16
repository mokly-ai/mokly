import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsFavouritesSavingScreen } from "../../../../../screens/product/settings/agents-favourites-screens";

export default defineScreen({
  title: "Agents · Favourites · Removal saving",
  description:
    "Agents — Cal pressed × on Opus 5.5 Max, and the account still saves the list. The row stays in its place, greyed, and its × says Removing… with the busy spinner; a screen reader hears Removing Opus 5.5 Max. The handles, the pickers, the other × and Add a favourite are off until the save ends. Then the row goes, or a failed save keeps it with the cause above the list.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog-agents.md",
  ],
  tags: ["product", "folio", "settings", "status"],
  render: (_props, { viewport }) => (
    <SettingsAgentsFavouritesSavingScreen viewport={viewport} />
  ),
});
