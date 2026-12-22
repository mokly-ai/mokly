import { defineScreen } from "@mokly/mokly";

import {
  PaletteAllScreen,
  PaletteAllEmptyScreen,
  PaletteAllLoadingScreen,
  PaletteAllErrorScreen,
  PaletteAllSearchScreen,
} from "../../../../../screens/product/viewer/palette-screens";

/** The named screen component that each state draws. */
const screens = {
  default: PaletteAllScreen,
  empty: PaletteAllEmptyScreen,
  loading: PaletteAllLoadingScreen,
  error: PaletteAllErrorScreen,
  search: PaletteAllSearchScreen,
};

export default defineScreen({
  title: "Command palette",
  description:
    "Command palette — ⌘K opens one search over the branches and pull requests, the open branch's history, the catalogue's screens and the viewer's actions, as a dialog near the top of the window on desktop and as the bottom sheet on a phone. It opens on All with an empty field: the recent branches, the changed screens and the first actions. The field keeps the focus, ↑ and ↓ move the active row, ↵ opens it, and esc closes the palette.",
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
      state: { enum: ["default", "empty", "loading", "error", "search"] },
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
      title: "Command palette · No match",
      description: "All with a query that matches nothing in any tab.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Command palette · Loading",
      description:
        "All while its reads run: each group draws one placeholder row under a bar.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Command palette · Error",
      description: "All after its reads failed, with one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
    {
      slug: "search",
      title: "Command palette · Search",
      description:
        "All with a query: at most five rows of each tab, in tab order. A tab with no match shows no group, so History has none here.",
      tags: ["product", "canvas", "viewer", "search"],
      props: { state: "search" },
    },
  ],
});
