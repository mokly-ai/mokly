import { defineScreen } from "@mokly/mokly";

import { FeedbackDropScreen } from "../../../../../screens/product/viewer/feedback-screens";

export default defineScreen({
  title: "Send feedback · Drop files",
  description:
    "Send feedback — Cal drags files over the window. The drop zone covers the whole dialog, and a drop attaches the files.",
  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/feedback.md",
  ],
  tags: ["product", "canvas", "viewer", "attach"],
  render: (_props, { viewport }) => <FeedbackDropScreen viewport={viewport} />,
});
