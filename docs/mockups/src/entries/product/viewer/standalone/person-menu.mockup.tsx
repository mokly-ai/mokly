import { defineScreen } from "@mokly/mokly";

import {
  ViewerPeopleMenuScreen,
  ViewerPersonMenuScreen,
} from "../../../../screens/product/viewer/presence-menu-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerPersonMenuScreen,
  people: ViewerPeopleMenuScreen,
};

export default defineScreen({
  title: "Standalone · Person menu",
  description:
    "Standalone — Alex's menu, open under Alex's avatar: who and where, then Go to and Follow. Go to opens the pull request, the screen and the viewport that Alex looks at once, and keeps the reader's own zoom and pan. Follow goes there too, then keeps the view in step with Alex's. A phone opens the menu as a bottom sheet whose rows are 44px touch targets.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/product-mockups-viewer-presence.md",
    "docs/protocol/cloud/viewer-chrome.md",
  ],
  tags: ["product", "canvas", "viewer", "presence", "menu"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "people"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "people",
      title: "Standalone · Person menu · People here",
      description:
        "Standalone — the list of people: the full bar's overflow lists the four that its stack has no room for, and the compact bar's control lists all seven. Each row names a person and where they are, and opens their menu. A phone opens the list as a bottom sheet titled People here.",
      tags: ["product", "canvas", "viewer", "presence", "menu"],
      props: { state: "people" },
    },
  ],
});
