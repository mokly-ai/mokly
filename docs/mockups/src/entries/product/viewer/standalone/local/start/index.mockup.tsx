import { defineScreen } from "@mokly/mokly";

import {
  StartNoProjectScreen,
  StartSignedOutScreen,
} from "../../../../../../screens/product/viewer/local-start-cloud-screens";
import {
  StartScreen,
  StartUnpushedScreen,
  StartWorktreeChosenScreen,
} from "../../../../../../screens/product/viewer/local-start-screens";

/** The named screen component that each state draws. */
const screens = {
  default: StartScreen,
  "new-worktree": StartWorktreeChosenScreen,
  "cloud-signed-out": StartSignedOutScreen,
  unpushed: StartUnpushedScreen,
  "cloud-no-project": StartNoProjectScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-app.md",
  "docs/protocol/cloud/agent-sessions.md",
];

export default defineScreen({
  title: "Local · Start place",
  description:
    "Start place — a draft from the Agent tab's +, with the picker under the composer open: Local checkout, chosen, works in this checkout; New worktree works on a new branch in its own folder; Cloud starts a new agent branch on Mokly Cloud. The app remembers the last choice for each repository.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "mac-app", "local", "start", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: [
          "default",
          "new-worktree",
          "cloud-signed-out",
          "unpushed",
          "cloud-no-project",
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
      slug: "new-worktree",
      title: "Local · Start place · New worktree",
      description:
        "Start place — New worktree is chosen, and its start branch, calummoore/sydney-v1, stands beside it. The new branch takes its name from the first message.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "start",
        "new-worktree",
      ],
      props: { state: "new-worktree" },
    },
    {
      slug: "cloud-signed-out",
      title: "Local · Start place · Signed out",
      description:
        "Start place — the app is signed out of Mokly, so Cloud is disabled and says why, and the picker falls back to Local checkout.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "start",
        "cloud-signed-out",
      ],
      props: { state: "cloud-signed-out" },
    },
    {
      slug: "unpushed",
      title: "Local · Start place · Unpushed commits",
      description:
        "Start place — Cloud is chosen while the checkout has two commits that are not on GitHub, so the line over the composer says that Cloud starts from the pushed commit.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "start",
        "unpushed",
      ],
      props: { state: "unpushed" },
    },
    {
      slug: "cloud-no-project",
      title: "Local · Start place · No project",
      description:
        "Start place — Cal is signed in, but the repository matches no Mokly project, so the Cloud row is disabled and says that a project makes it available. The picker stays on Local checkout.",
      tags: [
        "product",
        "canvas",
        "viewer",
        "mac-app",
        "local",
        "start",
        "cloud-no-project",
      ],
      props: { state: "cloud-no-project" },
    },
  ],
});
