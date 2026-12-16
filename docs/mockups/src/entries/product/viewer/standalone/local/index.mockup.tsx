import { defineScreen } from "@mokly/mokly";

import { LocalMoreScreen } from "../../../../../screens/product/viewer/local-more-screens";
import { LocalRepositoriesScreen } from "../../../../../screens/product/viewer/local-repository-screens";
import {
  LocalScreen,
  LocalSignedOutScreen,
} from "../../../../../screens/product/viewer/local-viewer";

/** The named screen component that each state draws. */
const screens = {
  default: LocalScreen,
  "signed-out": LocalSignedOutScreen,
  repositories: LocalRepositoriesScreen,
  more: LocalMoreScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups-mac-app.md",
  "docs/protocol/cloud/desktop-app.md",
  "docs/protocol/cloud/viewer-chrome.md",
];

export default defineScreen({
  title: "Local checkout",
  description:
    "Local checkout — the Mac app shows the live screens of a checkout on Cal's computer, calummoore/sydney-v1 in a Conductor worktree of mokly-cloud. The bar holds the repository, the checkout pill with its branch and the Local mark, and Cal's avatar. History, Share and New branch's + are left out, and the Changes tab has no Mokly check, because a checkout has no publication. The right panel keeps Browse, Inspect, Changes and the Agent tab.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "mac-app", "local", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "signed-out", "repositories", "more"] },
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
      title: "Local checkout · Signed out",
      description:
        "Local checkout — the app is not signed in to Mokly. Local mode works the same, and the bar's end holds Sign in, which opens the approval page in the browser.",
      tags: ["product", "canvas", "viewer", "mac-app", "local", "signed-out"],
      props: { state: "signed-out" },
    },
    {
      slug: "repositories",
      title: "Local checkout · Repositories",
      description:
        "Local checkout — the repository control opens Repositories over the live screens, as the cloud's project control opens Projects. Each repository the app has is a row with its folder, mokly-cloud says Current, and Add repository opens the folder dialog.",
      tags: ["product", "canvas", "viewer", "mac-app", "local", "repositories"],
      props: { state: "repositories" },
    },
    {
      slug: "more",
      title: "Local checkout · More",
      description:
        "Local checkout — More open on the compact bar of a narrow Mac window, and as a bottom sheet on a phone. Its first row is the repository in the cloud's project row, which opens Repositories, then the account rows. History and Share are left out. On the full bar, the avatar opens the account menu.",
      tags: ["product", "canvas", "viewer", "mac-app", "local", "more"],
      props: { state: "more" },
    },
  ],
});
