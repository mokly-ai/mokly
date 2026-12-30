import { defineScreen } from "@mokly/mokly";

import { NewThreadDropScreen } from "../../../../../../screens/product/viewer/new-thread-attachments";

export default defineScreen({
  title: "New thread · Attachments · Drop files",
  description:
    "New thread — Cal drags files over the box. The drop zone covers the field and the foot until he drops them.",
  tags: ["product", "canvas", "viewer", "threads", "drop"],
  render: (_props, { viewport }) => <NewThreadDropScreen viewport={viewport} />,
});
