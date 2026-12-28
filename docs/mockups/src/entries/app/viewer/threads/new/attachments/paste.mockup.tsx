import { defineScreen } from "@mokly/mokly";

import { NewThreadPasteScreen } from "../../../../../../screens/product/viewer/new-thread-attachments";

export default defineScreen({
  title: "New thread · Attachments · Pasted",
  description:
    "New thread — Cal pasted a stack trace of more than 40 lines, which became Pasted text.txt, and a screenshot, which became Pasted image.png. His first message stays in the field.",
  tags: ["product", "canvas", "viewer", "threads", "paste"],
  render: (_props, { viewport }) => (
    <NewThreadPasteScreen viewport={viewport} />
  ),
});
