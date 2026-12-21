import { defineScreen } from "@mokly/mokly";

import {
  ViewerStandaloneEmptyScreen,
  ViewerStandaloneErrorScreen,
  ViewerStandaloneLoadingScreen,
  ViewerStandaloneScreen,
} from "../../../../screens/product/viewer/standalone-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerStandaloneScreen,
  empty: ViewerStandaloneEmptyScreen,
  loading: ViewerStandaloneLoadingScreen,
  error: ViewerStandaloneErrorScreen,
};

export default defineScreen({
  title: "Branch",
  description: "Standalone — a ready publication for the selected branch.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/viewer.md",
  ],
  tags: ["product", "canvas", "viewer", "default"],
  useCasePaths: ["app/flows/browse", "app/flows/agent"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "empty", "loading", "error"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Branch · Empty",
      description:
        "Standalone — the branch has no ready publication in a deployment that runs no branch sandboxes: one line in the stage, with no action. Where branch sandboxes run, every reader's stage starts the branch's view sandbox instead.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Branch · Loading",
      description:
        "Standalone — a branch alias's own read: the chrome stays and names the branch while the publication loads, and the stage's waiting card names the read in its title.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Branch · Error",
      description:
        "Standalone — the publication is unavailable and the switcher recovers it.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
  ],
});
