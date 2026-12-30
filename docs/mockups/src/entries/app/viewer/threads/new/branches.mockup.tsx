import { defineScreen } from "@mokly/mokly";

import {
  NewThreadReadingScreen,
  NewThreadUnreadScreen,
} from "../../../../../screens/product/viewer/new-thread-screens";

/** The named screen component that each state draws. */
const screens = {
  default: NewThreadReadingScreen,
  failed: NewThreadUnreadScreen,
};

export default defineScreen({
  title: "New thread · Search branches",
  description:
    "New thread — the list of start branches while the read of Cal's search runs: the search keeps the focus and its text over one placeholder row.",
  tags: ["product", "canvas", "viewer", "threads", "loading"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "failed"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "failed",
      title: "New thread · Search branches · Failed",
      description:
        "New thread — the branches could not load. The list says so, and Try again is its one row.",
      tags: ["product", "canvas", "viewer", "threads", "error"],
      props: { state: "failed" },
    },
  ],
});
