import { defineScreen } from "@mokly/mokly";

import {
  ViewSandboxPullRequestScreen,
  ViewSandboxPullRequestStartingScreen,
} from "../../../../screens/product/viewer/view-sandbox-screens";

/** The named screen component that each state draws. */
const screens = {
  default: ViewSandboxPullRequestScreen,
  starting: ViewSandboxPullRequestStartingScreen,
};

export default defineScreen({
  title: "Pull request · Live",
  description:
    "Pull request — Cal's pull request #2 from the project's repository, with nothing published, opened by Cal, a member: the stage shows the live screens of its view sandbox on Changes, with Live after the change status, even while its first build runs. The pill names the pull request and the short SHA of its head, and no state.",
  relatedDocs: [
    "docs/protocol/cloud/view-sandboxes.md",
    "docs/protocol/cloud/viewer-builds.md",
    "docs/protocol/cloud/product-mockups-viewer-builds.md",
  ],
  tags: ["product", "canvas", "viewer", "live", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "starting"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "starting",
      title: "Pull request · Live · Starting",
      description:
        "Pull request — the pull request's view sandbox starts: Opening live screens over its setup steps, with the install running. The switcher's pull requests with nothing ready arrive here.",
      tags: ["product", "canvas", "viewer", "live", "loading"],
      props: { state: "starting" },
    },
  ],
});
