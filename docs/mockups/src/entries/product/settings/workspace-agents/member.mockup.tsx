import { defineScreen } from "@mokly/mokly";

import {
  SettingsWorkspaceAgentsMemberRefusedScreen,
  SettingsWorkspaceAgentsMemberScreen,
} from "../../../../screens/product/settings/agents-screens";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsWorkspaceAgentsMemberScreen,
  refused: SettingsWorkspaceAgentsMemberRefusedScreen,
};

export default defineScreen({
  title: "Workspace agents · Member",
  description:
    "Agents — Mokly Team's logins read by a member or a reviewer, who can read them but act on none: the kind of Claude's login and of Codex's, with no row menu. Static controls depict the documented action; no live writes occur.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
    "docs/protocol/cloud/agent-logins.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "refused"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "refused",
      title: "Workspace agents · Member · Refused",
      description:
        "Agents — Mokly Team's Claude API key stopped working, read by a member or a reviewer: Stopped working beside Claude, with no Replace and no row menu.",
      tags: ["product", "folio", "settings", "refused"],
      props: { state: "refused" },
    },
  ],
});
