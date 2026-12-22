import { defineScreen } from "@mokly/mokly";

import {
  PaletteHistoryScreen,
  PaletteHistoryEmptyScreen,
  PaletteHistoryLoadingScreen,
  PaletteHistoryErrorScreen,
} from "../../../../../screens/product/viewer/palette-screens";

/** The named screen component that each state draws. */
const screens = {
  default: PaletteHistoryScreen,
  empty: PaletteHistoryEmptyScreen,
  loading: PaletteHistoryLoadingScreen,
  error: PaletteHistoryErrorScreen,
};

export default defineScreen({
  title: "History",
  description:
    "Command palette · History — the publications and builds of the open branch, newest first, under the branch's name. The open publication says Current, and the keys start on it. History in the bar opens the palette on this tab.",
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
      title: "History · Empty",
      description:
        "History of a branch with no earlier publication, which offers the Branches tab.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "History · Loading",
      description: "History while its read runs.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "History · Error",
      description: "History after its read failed, with one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
  ],
});
