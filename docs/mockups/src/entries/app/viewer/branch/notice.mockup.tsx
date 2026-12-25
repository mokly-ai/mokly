import { defineScreen } from "@mokly/mokly";

import {
  ViewerNoticeAmberScreen,
  ViewerNoticeBlueScreen,
  ViewerNoticeGreenScreen,
  ViewerNoticeRedScreen,
  ViewerNoticeScreen,
} from "../../../../screens/product/viewer/notice-screen";

/** The named screen component that draws each color. */
const screens = {
  neutral: ViewerNoticeScreen,
  blue: ViewerNoticeBlueScreen,
  green: ViewerNoticeGreenScreen,
  amber: ViewerNoticeAmberScreen,
  red: ViewerNoticeRedScreen,
};

export default defineScreen({
  title: "Branch · Notice",
  description:
    "Standalone — the operator's notice in one bar at the top of the window, above the viewer: the warning glyph, the text and Close. This neutral notice takes the inverted ink of the scheme. The bar takes its own room, so the viewer is shorter by its height. It shows on every page of a signed-in person, and a closed notice stays closed in that browser until a new notice comes. On a phone the text starts at the left and wraps.",

  tags: ["product", "canvas", "viewer", "notice"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["color"],
    properties: {
      color: { enum: ["neutral", "blue", "green", "amber", "red"] },
    },
  } as const,
  props: { color: "neutral" },
  render: ({ color }, { viewport }) => {
    const Screen = screens[color];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "blue",
      title: "Branch · Notice · Blue",
      description:
        "Standalone — the notice in blue. The fill and its white ink are the same in both schemes.",
      tags: ["product", "canvas", "viewer", "notice"],
      props: { color: "blue" },
    },
    {
      slug: "green",
      title: "Branch · Notice · Green",
      description:
        "Standalone — the notice in green. The fill and its white ink are the same in both schemes.",
      tags: ["product", "canvas", "viewer", "notice"],
      props: { color: "green" },
    },
    {
      slug: "amber",
      title: "Branch · Notice · Amber",
      description:
        "Standalone — the notice in amber. The fill and its dark ink are the same in both schemes.",
      tags: ["product", "canvas", "viewer", "notice"],
      props: { color: "amber" },
    },
    {
      slug: "red",
      title: "Branch · Notice · Red",
      description:
        "Standalone — the notice in red, which the reader cannot close, so the bar has no Close. The fill and its white ink are the same in both schemes. On a phone the bar is as high as its text.",
      tags: ["product", "canvas", "viewer", "notice"],
      props: { color: "red" },
    },
  ],
});
