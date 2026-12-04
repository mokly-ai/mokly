import { defineScreen } from "@mokly/mokly";

import { SettingsWorkspaceAgentsMemberScreen } from "../../../../screens/product/settings/agents-screens";

export default defineScreen({
  title: "Workspace agents · Member",
  description:
    "Agents — Mokly Team's login read by a member or a reviewer, who can read it but act on none: Claude's kind of login, with no row menu. Static controls depict the documented action; no live writes occur.",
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
