import { defineScreen } from "@mokly/mokly";

import {
  PaletteScreensScreen,
  PaletteScreensEmptyScreen,
  PaletteScreensLoadingScreen,
  PaletteScreensErrorScreen,
  PaletteScreensSearchScreen,
} from "../../../../../screens/product/viewer/palette-screens";

/** The named screen component that each state draws. */
const screens = {
  default: PaletteScreensScreen,
  empty: PaletteScreensEmptyScreen,
  loading: PaletteScreensLoadingScreen,
  error: PaletteScreensErrorScreen,
  search: PaletteScreensSearchScreen,
};

export default defineScreen({
  title: "Screens",
  description:
    "Command palette · Screens — the screens of the open publication's catalogue, in catalogue order, under the catalogue's section. A row says whether its screen changed. The screen the reader is on says Current. A row opens its screen in the viewer and closes the palette.",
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
      title: "Screens · No match",
      description: "Screens with a query that matches no screen.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Screens · Loading",
      description: "Screens while the catalogue index loads.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Screens · Error",
      description:
        "Screens after the catalogue index could not load, with one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
    {
      slug: "search",
      title: "Screens · Search",
      description:
        "Screens with a query, matched by the catalogue's own search rule.",
      tags: ["product", "canvas", "viewer", "search"],
      props: { state: "search" },
    },
  ],
});
