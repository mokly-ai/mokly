import { defineScreen } from "@mokly/mokly";

import {
  PaletteActionsScreen,
  PaletteActionsEmptyScreen,
} from "../../../../../screens/product/viewer/palette-screens";

/** The named screen component that each state draws. */
const screens = {
  default: PaletteActionsScreen,
  empty: PaletteActionsEmptyScreen,
};

export default defineScreen({
  title: "Actions",
  description:
    "Command palette · Actions — the viewer's actions in three groups: this branch, the project and the account. Each one does what the same control of the viewer does, and shows only where the viewer offers that control. Theme names the scheme that it switches to.",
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
      state: { enum: ["default", "empty"] },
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
      title: "Actions · No match",
      description: "Actions with a query that matches no action.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
  ],
});
