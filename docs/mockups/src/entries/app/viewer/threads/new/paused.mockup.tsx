import { defineScreen } from "@mokly/mokly";

import {
  NewThreadNoLoginScreen,
  NewThreadPausedScreen,
} from "../../../../../screens/product/viewer/new-thread-screens";

/** The named screen component that each state draws. */
const screens = {
  default: NewThreadPausedScreen,
  "no-login": NewThreadNoLoginScreen,
};

export default defineScreen({
  title: "New thread · Messages paused",
  description:
    "New thread — agent messages are paused, which a line over the message says. A title alone still creates the thread.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "no-login"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "no-login",
      title: "New thread · No Claude login",
      description:
        "New thread — no login can run a turn. The notice takes the message's place with the way to connect Claude, and a title alone still creates the thread.",
      tags: ["product", "canvas", "viewer", "threads", "no-login"],
      props: { state: "no-login" },
    },
  ],
});
