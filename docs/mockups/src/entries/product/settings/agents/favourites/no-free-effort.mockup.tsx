import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsFavouritesTakenScreen } from "../../../../../screens/product/settings/agents-favourites-screens";

export default defineScreen({
  title: "Agents · Favourites · Every effort taken",
  description:
    "Agents — Cal picked Haiku 5.5 in Add a favourite while Haiku 5.5 is a favourite at each of its efforts: the pick added nothing and saved nothing, and a muted line under the list says why until his next change. A screen reader reads the line out.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog-agents.md",
  ],
  tags: ["product", "folio", "settings", "status"],
  render: (_props, { viewport }) => (
    <SettingsAgentsFavouritesTakenScreen viewport={viewport} />
  ),
});
