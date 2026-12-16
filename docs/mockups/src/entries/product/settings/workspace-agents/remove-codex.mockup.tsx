import { defineScreen } from "@mokly/mokly";

import { SettingsWorkspaceAgentsRemoveCodexScreen } from "../../../../screens/product/settings/agents-codex-screens";

export default defineScreen({
  title: "Remove the workspace's Codex login",
  description:
    "Remove the workspace's Codex login — the question asked over Mokly Team's Codex row, from its menu's Remove, read by Cal, an owner, naming the turns that stop. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  render: (_props, { viewport }) => (
    <SettingsWorkspaceAgentsRemoveCodexScreen viewport={viewport} />
  ),
});
