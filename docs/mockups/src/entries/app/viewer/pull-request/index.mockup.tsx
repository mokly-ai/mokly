import { defineScreen } from "@mokly/mokly";

import {
  ViewerPullRequestEmptyScreen,
  ViewerPullRequestErrorScreen,
  ViewerPullRequestLoadingScreen,
  ViewerPullRequestScreen,
} from "../../../../screens/product/viewer/pull-request-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerPullRequestScreen,
  empty: ViewerPullRequestEmptyScreen,
  loading: ViewerPullRequestLoadingScreen,
  error: ViewerPullRequestErrorScreen,
};

export default defineScreen({
  title: "Pull request",
  description:
    "Pull request — the check link's publication, with the Changes filter preselected. In the right panel, the Changes section of Browse holds the cloud's Mokly check under its heading, which says it succeeded, gives its changed, added and removed counts, and links the pull request's checks on GitHub, and then the compare modes. The change stepper stands on the canvas, left of the zoom pill. The phone keeps the panel's sheet closed and shows the stepper above the dock.",

  tags: ["product", "canvas", "viewer", "default"],
  useCasePaths: ["app/flows/browse"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Pull request · Empty",
      description:
        "Pull request — nothing is published yet in a deployment that runs no branch sandboxes: one line in the stage, with no action.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Pull request · Loading",
      description:
        "Pull request — the chrome stays while the publication loads, and the stage's waiting card names the read in its title.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Pull request · Error",
      description:
        "Pull request — the publication is unavailable and the list of threads recovers it.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
  ],
});
