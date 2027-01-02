import { defineScreen } from "@mokly/mokly";

import {
  SettingsWorkspaceReviewerEmptyScreen,
  SettingsWorkspaceReviewerScreen,
} from "../../../../screens/product/settings/workspace-reviewer-pane";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsWorkspaceReviewerScreen,
  empty: SettingsWorkspaceReviewerEmptyScreen,
};

export default defineScreen({
  title: "Workspace · Reviewer",
  description:
    "Workspace — read by a reviewer: the name, the facts and the projects, with no Create project and no control that changes the workspace. Static controls depict the documented action; no live writes occur.",
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "empty"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Workspace · Reviewer · Empty",
      description:
        "Workspace — a workspace with no project, read by a reviewer: No projects yet and whom to ask for the first one. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
  ],
});
