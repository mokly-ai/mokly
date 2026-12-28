import { defineScreen } from "@mokly/mokly";

import {
  NewThreadCreatingScreen,
  NewThreadMessageScreen,
  NewThreadScreen,
  NewThreadStartFromScreen,
  NewThreadTitleScreen,
} from "../../../../../screens/product/viewer/new-thread-screens";

/** The named screen component that each state draws. */
const screens = {
  default: NewThreadScreen,
  title: NewThreadTitleScreen,
  message: NewThreadMessageScreen,
  "start-from": NewThreadStartFromScreen,
  creating: NewThreadCreatingScreen,
};

export default defineScreen({
  title: "New thread",
  description:
    "New thread — the + of the Threads panel opened the box: the title, a first message to Claude, and the clip, the model, the start branch and Create thread in the foot.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  useCasePaths: ["app/flows/threads"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "title", "message", "start-from", "creating"],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "title",
      title: "New thread · Title alone",
      description:
        "New thread — a title with no message. Create thread makes the branch and starts no turn.",
      tags: ["product", "canvas", "viewer", "threads", "title"],
      props: { state: "title" },
    },
    {
      slug: "message",
      title: "New thread · Message alone",
      description:
        "New thread — a message with no title. Claude names the thread.",
      tags: ["product", "canvas", "viewer", "threads", "message"],
      props: { state: "message" },
    },
    {
      slug: "start-from",
      title: "New thread · Start from",
      description:
        "New thread — the start branch opened its list, with main checked.",
      tags: ["product", "canvas", "viewer", "threads", "start-from"],
      props: { state: "start-from" },
    },
    {
      slug: "creating",
      title: "New thread · Creating",
      description:
        "New thread — the write runs. Both fields keep their text, disabled.",
      tags: ["product", "canvas", "viewer", "threads", "creating"],
      props: { state: "creating" },
    },
  ],
});
