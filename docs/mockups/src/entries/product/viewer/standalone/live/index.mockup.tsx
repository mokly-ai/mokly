import { defineScreen } from "@mokly/mokly";

import {
  ViewSandboxFailedScreen,
  ViewSandboxLiveScreen,
  ViewSandboxMinutesScreen,
  ViewSandboxRepositoryScreen,
  ViewSandboxStartingScreen,
} from "../../../../../screens/product/viewer/view-sandbox-screens";

/** The named screen component that each state draws. */
const screens = {
  default: ViewSandboxLiveScreen,
  starting: ViewSandboxStartingScreen,
  minutes: ViewSandboxMinutesScreen,
  repository: ViewSandboxRepositoryScreen,
  failed: ViewSandboxFailedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/view-sandboxes.md",
  "docs/protocol/cloud/viewer-builds.md",
  "docs/protocol/cloud/viewer-chrome-live-stage.md",
  "docs/protocol/cloud/product-mockups-viewer-builds.md",
];

export default defineScreen({
  title: "Standalone · Live",
  description:
    "Standalone — a new project's default branch with nothing published, opened by Cal, a member: the stage shows the live screens of the branch's view sandbox, with Live after the change status. The pill names the branch and the short SHA of the head that the sandbox checked out, and no state.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "live", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "starting", "minutes", "repository", "failed"],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "starting",
      title: "Standalone · Live · Starting",
      description:
        "Standalone — the view sandbox starts as Cal opens the branch: Opening live screens over its setup steps, with the clone done and the install running. Onboarding's Open project and the switcher's branches with nothing ready arrive here.",
      tags: ["product", "canvas", "viewer", "live", "loading"],
      useCasePaths: [
        "flows/product-onboarding",
        "flows/product-private-project",
      ],
      props: { state: "starting" },
    },
    {
      slug: "minutes",
      title: "Standalone · Live · Minutes spent",
      description:
        "Standalone — the workspace's session minutes are spent, so the start was refused: when the live screens resume, the minutes used, and Cal's Upgrade to Team as an owner.",
      tags: ["product", "canvas", "viewer", "live", "error"],
      props: { state: "minutes" },
    },
    {
      slug: "repository",
      title: "Standalone · Live · Repository",
      description:
        "Standalone — Mokly cannot reach the project's repository through the GitHub App, so the start was refused, with Try again.",
      tags: ["product", "canvas", "viewer", "live", "error"],
      props: { state: "repository" },
    },
    {
      slug: "failed",
      title: "Standalone · Live · Failed",
      description:
        "Standalone — the view sandbox ended before its live screens were ready, with Try again, which starts it again.",
      tags: ["product", "canvas", "viewer", "live", "error"],
      props: { state: "failed" },
    },
  ],
});
