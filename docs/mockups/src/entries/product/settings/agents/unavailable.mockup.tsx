import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsUnavailableScreen } from "../../../../screens/product/settings/agents-screens";

export default defineScreen({
  title: "Agents · Opens soon",
  description:
    "Agents — Cal's pane on a deployment without the key that seals logins, which answers every login read with operation-unavailable: Logins open soon., where the logins would be, with no Try again. His favourites stand under it. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "unavailable"],
  render: (_props, { viewport }) => (
    <SettingsAgentsUnavailableScreen viewport={viewport} />
  ),
});
