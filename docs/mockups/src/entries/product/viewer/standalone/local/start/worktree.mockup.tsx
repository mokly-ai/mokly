import { defineScreen } from "@mokly/mokly";

import {
  WorktreeFailedScreen,
  WorktreePreparingScreen,
} from "../../../../../../screens/product/viewer/local-start-screens";

/** The named screen component that each state draws. */
const screens = {
  default: WorktreePreparingScreen,
  failed: WorktreeFailedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-app.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Local · New worktree",
  description:
    "New worktree — after Send, the window opens the new worktree. The pill names its new branch and says Starting, the stage keeps the screens of the checkout that the session started from under their note, and the Agent tab shows the first message with the steps of the setup: the branch, the install of its dependencies and the start of Mokly.",
  relatedDocs,
  tags: [
    "product",
    "canvas",
    "viewer",
    "mac-app",
    "local",
    "worktree",
    "default",
  ],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "failed"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "failed",
      title: "Local · New worktree · Setup failed",
      description:
        "New worktree — the install failed: the log says Setup failed, with Try again and the install's output in Details. The worktree stays.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "worktree",
        "failed",
      ],
      props: { state: "failed" },
    },
  ],
});
