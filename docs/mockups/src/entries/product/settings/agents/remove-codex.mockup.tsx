import { defineScreen } from "@mokly/mokly";

import { SettingsAgentsRemoveCodexScreen } from "../../../../screens/product/settings/agents-codex-screens";

export default defineScreen({
  title: "Remove your Codex login",
  description:
    "Remove your Codex login — the question asked over Cal's Codex row, from its menu's Remove, naming the turns that stop. Remove's write is the same for every agent, so Remove your Claude login draws it. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  render: (_props, { viewport }) => (
    <SettingsAgentsRemoveCodexScreen viewport={viewport} />
  ),
});
