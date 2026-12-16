import { defineScreen } from "@mokly/mokly";

import {
  StartCloudRightsScreen,
  StartGitHubAgainScreen,
  StartNoPlanScreen,
  StartNotOnGitHubScreen,
} from "../../../../../../screens/product/viewer/local-start-cloud-screens";

/** The named screen component that each state draws. */
const screens = {
  default: StartCloudRightsScreen,
  "github-again": StartGitHubAgainScreen,
  "no-plan": StartNoPlanScreen,
  "not-on-github": StartNotOnGitHubScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/agent-sessions-local.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Local · Start place · Cloud unavailable",
  description:
    "Start place — Cal is signed in to a matched project, but his GitHub account is not connected, so the Cloud row is disabled and its one line says to connect GitHub. A reader who cannot start agents, or a project whose repository is not connected, gets the same row with its own line. The picker stays on Local checkout.",
  relatedDocs,
  tags: [
    "product",
    "canvas",
    "viewer",
    "mac-app",
    "local",
    "start",
    "cloud",
    "default",
  ],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "github-again", "no-plan", "not-on-github"],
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
      slug: "github-again",
      title: "Local · Start place · Cloud · GitHub again",
      description:
        "Start place — Mokly cannot use Cal's GitHub token any more, so Cloud is disabled and says to sign in with GitHub again.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "start",
        "cloud",
        "github-again",
      ],
      props: { state: "github-again" },
    },
    {
      slug: "no-plan",
      title: "Local · Start place · Cloud · Plan",
      description:
        "Start place — the project's plan has no agent branches, so Cloud is disabled and says to upgrade to Team.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "start",
        "cloud",
        "no-plan",
      ],
      props: { state: "no-plan" },
    },
    {
      slug: "not-on-github",
      title: "Local · Start place · Cloud · Branch not on GitHub",
      description:
        "Start place — the checkout's branch is not on GitHub, so Cloud has nothing to start from. Cloud is disabled and says to push the branch.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "start",
        "cloud",
        "not-on-github",
      ],
      props: { state: "not-on-github" },
    },
  ],
});
