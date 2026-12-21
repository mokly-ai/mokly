import { defineScreen } from "@mokly/mokly";

import { SettingsWorkspaceAgentsUnavailableScreen } from "../../../../screens/product/settings/agents-screens";

export default defineScreen({
  title: "Workspace agents · Opens soon",
  description:
    "Agents — Mokly Team's pane on a deployment without the key that seals logins, which answers every login read with operation-unavailable: Logins open soon., where the logins would be, for every reader, with no Try again. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "unavailable"],
  render: (_props, { viewport }) => (
    <SettingsWorkspaceAgentsUnavailableScreen viewport={viewport} />
  ),
});
