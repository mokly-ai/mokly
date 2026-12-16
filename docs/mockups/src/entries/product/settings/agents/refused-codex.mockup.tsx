import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsRefusedCodexScreen } from "../../../../screens/product/settings/agents-codex-screens";

export default defineScreen({
  title: "Agents · Codex refused",
  description:
    "Agents — Cal's Codex API key stopped working, so his Codex turns skip it: Stopped working beside Codex, and Replace, which opens Connect Codex, before the row's menu, or under the kind on a phone. His Claude subscription above it keeps working. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "refused"],
  render: (_props, { viewport }) => (
    <SettingsAgentsRefusedCodexScreen viewport={viewport} />
  ),
});
