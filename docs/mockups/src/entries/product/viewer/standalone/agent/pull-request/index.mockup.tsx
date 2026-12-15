import { defineScreen } from "@mokly/mokly";

import {
  AgentPullRequestNoAccessScreen,
  AgentPullRequestNoCommitsScreen,
  AgentPullRequestScreen,
  AgentPullRequestSignInScreen,
  AgentPullRequestStartBranchScreen,
} from "../../../../../../screens/product/viewer/agent-pull-request-screens";

/** The named screen component that each state draws. */
const screens = {
  default: AgentPullRequestScreen,
  "sign-in": AgentPullRequestSignInScreen,
  "no-commits": AgentPullRequestNoCommitsScreen,
  "start-branch-missing": AgentPullRequestStartBranchScreen,
  "no-access": AgentPullRequestNoAccessScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/viewer-chrome-agent.md",
  "docs/protocol/cloud/agent-sessions-pull-request-route.md",
  "docs/protocol/cloud/github-app-requests.md",
];

export default defineScreen({
  title: "Agent · Open pull request",
  description:
    "Agent — Open pull request opened the branch's pull request into calummoore/sydney-v1, or found the one that is open, and the branch line links Pull request #5 on GitHub in its place.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "agent", "pull-request"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: [
          "default",
          "sign-in",
          "no-commits",
          "start-branch-missing",
          "no-access",
        ],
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
      slug: "sign-in",
      title: "Agent · Open pull request · Sign in again",
      description:
        "Agent — GitHub refused Cal's GitHub token at the press. The composer stays, because only the press needs a new sign-in.",
      tags: ["product", "canvas", "viewer", "agent", "sign-in"],
      props: { state: "sign-in" },
    },
    {
      slug: "no-commits",
      title: "Agent · Open pull request · No new commits",
      description:
        "Agent — Pull request #5 merged, so the branch line offers Open pull request again. Cal presses it with no new commit on GitHub.",
      tags: ["product", "canvas", "viewer", "agent", "no-commits"],
      props: { state: "no-commits" },
    },
    {
      slug: "start-branch-missing",
      title: "Agent · Open pull request · Start branch gone",
      description:
        "Agent — GitHub deleted calummoore/sydney-v1 without a merged pull request from it.",
      tags: ["product", "canvas", "viewer", "agent", "start-branch-missing"],
      props: { state: "start-branch-missing" },
    },
    {
      slug: "no-access",
      title: "Agent · Open pull request · No access",
      description: "Agent — GitHub refused Cal's account on the repository.",
      tags: ["product", "canvas", "viewer", "agent", "no-access"],
      props: { state: "no-access" },
    },
  ],
});
