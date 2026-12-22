import { defineScreen } from "@mokly/mokly";

import {
  PaletteBranchesScreen,
  PaletteBranchesEmptyScreen,
  PaletteBranchesLoadingScreen,
  PaletteBranchesErrorScreen,
} from "../../../../../screens/product/viewer/palette-screens";

/** The named screen component that each state draws. */
const screens = {
  default: PaletteBranchesScreen,
  empty: PaletteBranchesEmptyScreen,
  loading: PaletteBranchesLoadingScreen,
  error: PaletteBranchesErrorScreen,
};

export default defineScreen({
  title: "Branches",
  description:
    "Command palette · Branches — the switcher's rows in the palette: branches with the default first, then pull requests. The branch the reader is on says Current, and the keys start on it. The publication pill opens the palette on this tab.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/viewer-chrome.md",
    "docs/protocol/cloud/viewer-chrome-switcher.md",
  ],
  tags: ["product", "canvas", "viewer", "default"],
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
      title: "Branches · No match",
      description:
        "Branches with a query that matches no branch or pull request.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Branches · Loading",
      description:
        "Branches while the references load: each group draws one placeholder row under a bar.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Branches · Error",
      description:
        "Branches after the references could not load, with one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
  ],
});
