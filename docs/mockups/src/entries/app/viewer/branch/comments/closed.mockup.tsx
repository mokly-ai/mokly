import { defineScreen } from "@mokly/mokly";

import { CommentsClosedScreen } from "../../../../../screens/product/viewer/comments-list-screens";

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
];

export default defineScreen({
  title: "Branch · Comments · Sheet closed",
  description:
    "Comments — on a phone, Cal closed the right panel's sheet while the Comments tab is current: the pins stay over the stage, here the hero's pin in Maya Chen's colour, and the dock names the Comments tab, which opens the sheet on it again. A desktop keeps the tab in the right panel.",
  relatedDocs,
  tags: ["product", "canvas", "viewer", "comments", "closed"],
  render: (_props, { viewport }) => (
    <CommentsClosedScreen viewport={viewport} />
  ),
});
