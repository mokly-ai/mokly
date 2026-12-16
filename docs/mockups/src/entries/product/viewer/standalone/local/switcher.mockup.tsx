import { defineScreen } from "@mokly/mokly";

import {
  LocalSwitcherNoProjectScreen,
  LocalSwitcherOfflineScreen,
  LocalSwitcherScreen,
  LocalSwitcherSignedOutScreen,
} from "../../../../../screens/product/viewer/local-switcher-screens";

/** The named screen component that each state draws. */
const screens = {
  default: LocalSwitcherScreen,
  "signed-out": LocalSwitcherSignedOutScreen,
  offline: LocalSwitcherOfflineScreen,
  "no-project": LocalSwitcherNoProjectScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-app.md",
  "docs/protocol/cloud/viewer-chrome-switcher.md",
];

export default defineScreen({
  title: "Local · Switcher",
  description:
    "Switcher in local mode — the search finds a branch or a checkout. The Local group lists the checkouts of mokly-cloud that git worktree list gives, each with its branch, whether Mokly runs in it, and its folder: the main checkout, Cal's Conductor and T3 Code worktrees and a worktree that the app made. The checkout Cal reads says Current. A stopped checkout opens with its start. Under it stand the branches and pull requests of Mokly Cloud, the project whose repository and configuration path match, which open their publications.",
  relatedDocs,
  tags: [
    "product",
    "canvas",
    "viewer",
    "mac-app",
    "local",
    "switcher",
    "default",
  ],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "signed-out", "offline", "no-project"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "signed-out",
      title: "Local · Switcher · Signed out",
      description:
        "Switcher in local mode while the app is signed out of Mokly: the checkouts work, and Sign in stands in place of the published branches.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "switcher",
        "signed-out",
      ],
      props: { state: "signed-out" },
    },
    {
      slug: "offline",
      title: "Local · Switcher · Offline",
      description:
        "Switcher in local mode while the computer is offline: the checkouts work, and the line that says so with Try again stands in place of the published branches.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "switcher",
        "offline",
      ],
      props: { state: "offline" },
    },
    {
      slug: "no-project",
      title: "Local · Switcher · No project",
      description:
        "Switcher in local mode while Cal is signed in but the repository matches no Mokly project: the checkouts work, and Create project, which opens the create-project step, stands in place of the published branches.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "switcher",
        "no-project",
      ],
      props: { state: "no-project" },
    },
  ],
});
