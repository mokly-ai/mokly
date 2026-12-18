import { defineScreen } from "@mokly/mokly";

import {
  CommentsEmptyScreen,
  CommentsErrorScreen,
  CommentsLoadingScreen,
  CommentsResolvedScreen,
  CommentsScreen,
} from "../../../../../screens/product/viewer/comments-list-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsScreen,
  empty: CommentsEmptyScreen,
  loading: CommentsLoadingScreen,
  error: CommentsErrorScreen,
  resolved: CommentsResolvedScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Standalone · Comments",
  description:
    "Comments — Cal pressed Comments in the bar, so the comments panel shows beside the stage, and the control draws pressed. The panel lists the open threads of Home: Maya's on the hero's button, a component instance in the phone view; Alex's on the heading, an element of the desktop view; and Sam's on the whole screen. Each row opens its thread. Each thread on a part has a pin over its part, which names its starter and its part; a thread on the screen has none. The pins show while the panel shows. Show switches the list between the open and the resolved threads. The composer of a new thread waits at the panel's foot. On a phone the panel covers the stage under the bar, so it draws no pins.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "resolved"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Standalone · Comments · Empty",
      description:
        "Comments — Home has no open thread, so the list says so in one line, over the composer, and the stage draws no pin.",
      tags: [...tags, "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Standalone · Comments · Loading",
      description:
        "Comments — the read of Home's threads runs, as when the panel opens or the filter changes: three rows stand in their placeholder form, and a screen reader hears Reading comments. The pins show when the read answers.",
      tags: [...tags, "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Standalone · Comments · Failed read",
      description:
        "Comments — the read of Home's threads failed. The panel says Comments couldn’t load as an alert, with Try again, which reads the list again, and Details with Mokly's reference. The composer stays, so a new comment can still post.",
      tags: [...tags, "error"],
      props: { state: "error" },
    },
    {
      slug: "resolved",
      title: "Standalone · Comments · Resolved",
      description:
        "Comments — Show is on Resolved: the list holds the thread on the first card, which Cal answered and resolved, and the stage draws its pin alone.",
      tags,
      props: { state: "resolved" },
    },
  ],
});
