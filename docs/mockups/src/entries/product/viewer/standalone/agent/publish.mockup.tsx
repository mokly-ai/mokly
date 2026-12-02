import { defineScreen } from "@mokly/mokly";

import {
  AgentMovedScreen,
  AgentPermissionScreen,
  AgentProtectedScreen,
  AgentPublishScreen,
  AgentPullRequestScreen,
} from "../../../../../screens/product/viewer/agent-publish-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentPublishScreen,
  "pull-request": AgentPullRequestScreen,
  moved: AgentMovedScreen,
  protected: AgentProtectedScreen,
  permission: AgentPermissionScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome.md",
  "docs/product-direction.md",
];

export default defineScreen({
  title: "Agent · Published",
  description:
    "Agent — Publish committed the change to Cal's branch. The log links the commit on GitHub, and nothing is left to publish.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "published"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "pull-request", "moved", "protected", "permission"],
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
      slug: "pull-request",
      title: "Agent · Published · Pull request",
      description:
        "Agent — on main, the default branch, Publish opened a pull request from a new branch. The session moves to that branch for its next Publish.",
      tags: ["product", "canvas", "viewer", "agent", "pull-request"],
      props: { state: "pull-request" },
    },
    {
      slug: "moved",
      title: "Agent · Published · Branch moved",
      description:
        "Agent — the branch has new commits since the session started, so Publish refused. Update session brings the session to the new head first.",
      tags: ["product", "canvas", "viewer", "agent", "moved"],
      props: { state: "moved" },
    },
    {
      slug: "protected",
      title: "Agent · Published · Protected branch",
      description:
        "Agent — GitHub's branch protection refused the commit that the rule read allowed. Open pull request sends the change through a pull request instead.",
      tags: ["product", "canvas", "viewer", "agent", "protected"],
      props: { state: "protected" },
    },
    {
      slug: "permission",
      title: "Agent · Published · App permission",
      description:
        "Agent — the Mokly app may not change files in the repository yet. Publish stays the way back, beside the link to the permission on GitHub.",
      tags: ["product", "canvas", "viewer", "agent", "permission"],
      props: { state: "permission" },
    },
  ],
});
