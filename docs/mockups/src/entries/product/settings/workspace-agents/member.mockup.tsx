import { defineScreen } from "@mokly/mokly";

import { SettingsWorkspaceAgentsMemberScreen } from "../../../../screens/product/settings/agents-screens";

export default defineScreen({
  title: "Workspace agents · Member",
  description:
    "Agents — Mokly Team's logins read by a member or a reviewer, who can read them but act on none: Claude's kind of login and Codex not connected, with no row menu and no Connect. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  render: (_props, context) => (
    <SettingsWorkspaceAgentsMemberScreen viewport={context.viewport} />
  ),
});
