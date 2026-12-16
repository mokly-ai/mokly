import { defineScreen } from "@mokly/mokly";

import { SettingsWorkspaceAgentsRefusedCodexScreen } from "../../../../screens/product/settings/agents-codex-screens";

export default defineScreen({
  title: "Workspace agents · Codex refused",
  description:
    "Agents — Mokly Team's own Codex endpoint stopped working, read by Cal, an owner: Stopped working beside Codex, and Replace, which opens Connect Codex, before the row's menu, or under the kind on a phone. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "refused"],
  render: (_props, { viewport }) => (
    <SettingsWorkspaceAgentsRefusedCodexScreen viewport={viewport} />
  ),
});
