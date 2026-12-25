import { defineScreen } from "@mokly/mokly";

import { NewThreadBlankScreen } from "../../../../../screens/product/viewer/new-thread-screens";

export default defineScreen({
  title: "New thread · Blank",
  description:
    "New thread — the box as it opens. Create thread waits for a title or a message.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  render: (_, { viewport }) => <NewThreadBlankScreen viewport={viewport} />,
});
