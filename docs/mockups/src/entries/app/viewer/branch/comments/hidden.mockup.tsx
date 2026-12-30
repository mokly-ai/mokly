import { defineScreen } from "@mokly/mokly";

import {
  CommentsHiddenScreen,
  CommentsHiddenThreadScreen,
} from "../../../../../screens/product/viewer/comments-hidden-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsHiddenScreen,
  thread: CommentsHiddenThreadScreen,
};

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Branch · Comments · Hidden view",
  description:
    "Comments — the stage hides the desktop views: on a desktop Cal turned Desktop off in the Frames filter, and a phone shows one mobile frame. A pin shows only on the view where its conversation started, so Alex's conversation on the heading of Desktop · Light has no pin. It stays in the list, and its row draws the hidden mark, an eye struck through, beside its view.",
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "thread"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "thread",
      title: "Branch · Comments · Conversation on a hidden view",
      description:
        "Comments — the heading's conversation open while the stage hides its view. The stage keeps its view, the heading draws the hidden mark beside Desktop · Light, and the note under it says This view is hidden., with Show it, which shows the view and moves the stage to the part's frame.",
      tags,
      props: { state: "thread" },
    },
  ],
});
