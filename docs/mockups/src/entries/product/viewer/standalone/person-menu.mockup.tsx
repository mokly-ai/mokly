import { defineScreen } from "@mokly/mokly";

import {
  ViewerListedMenuScreen,
  ViewerPeopleMenuScreen,
  ViewerPersonMenuScreen,
} from "../../../../screens/product/viewer/presence-menu-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerPersonMenuScreen,
  people: ViewerPeopleMenuScreen,
  "from-list": ViewerListedMenuScreen,
};

export default defineScreen({
  title: "Standalone · Person menu",
  description:
    "Standalone — Alex's menu, open under Alex's avatar: who and where, then Go to and Follow. Go to opens the pull request, the screen and the viewport that Alex looks at once, and keeps the reader's own zoom and pan. Follow goes there too, then keeps the view in step with Alex's. A phone opens the menu as a bottom sheet whose rows are 44px touch targets.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/product-mockups-viewer-presence.md",
    "docs/protocol/cloud/live-presence.md",
    "docs/protocol/cloud/viewer-chrome.md",
  ],
  tags: ["product", "canvas", "viewer", "presence", "menu"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "people", "from-list"] } },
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
        "Standalone — the list of people: the full bar's overflow lists the four that its stack has no room for, and the compact bar's control lists all seven. Each row names a person and where they are, and opens their menu in the list's place. The rows of Alex and Jordan Lee lead to the drawings of their menus.",
      tags: ["product", "canvas", "viewer", "presence", "menu"],
      props: { state: "people" },
    },
    {
      slug: "from-list",
      title: "Standalone · Person menu · From the list",
      description:
        "Standalone — Jordan Lee's menu, which their row in the list opens in the list's place: under the overflow on the full bar, and under the compact bar's control. Go to leads to many people on the branch, where Jordan Lee is. No drawing follows Jordan Lee, so Follow leads nowhere in the catalogue. A phone opens the menu as a bottom sheet titled with Jordan Lee and their place.",
      tags: ["product", "canvas", "viewer", "presence", "menu"],
      props: { state: "from-list" },
    },
  ],
});
