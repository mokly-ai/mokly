import { defineScreen } from "@mokly/mokly";

import { ViewerNoticeScreen } from "../../../../screens/product/viewer/notice-screen";

export default defineScreen({
  title: "Branch · Notice",
  description:
    "Standalone — the operator's notice in one bar at the top of the window, above the viewer, in the inverted ink of the scheme: the warning glyph, the text and Close. The bar takes its own room, so the viewer is shorter by its height. It shows on every page of a signed-in person, and a closed notice stays closed in that browser until a new notice comes. On a phone the text starts at the left and wraps.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/operator-switches.md",
  ],
  tags: ["product", "canvas", "viewer", "notice"],
  render: (_props, { viewport }) => <ViewerNoticeScreen viewport={viewport} />,
});
