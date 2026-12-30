import { defineScreen } from "@mokly/mokly";

import { NewThreadContextScreen } from "../../../../../screens/product/viewer/new-thread-attachments";

export default defineScreen({
  title: "New thread · Context",
  description:
    "New thread — Cal opened New thread from Home with the hero's Get started button selected. The chip button.hero-action in Home stands over his first message, with Remove, and goes with it to Claude.",
  tags: ["product", "canvas", "viewer", "threads", "context"],
  render: (_props, { viewport }) => (
    <NewThreadContextScreen viewport={viewport} />
  ),
});
