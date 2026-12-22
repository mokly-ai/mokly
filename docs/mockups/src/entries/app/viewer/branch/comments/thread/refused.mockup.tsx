import { defineScreen } from "@mokly/mokly";

import {
  CommentsReplyRefusedScreen,
  CommentsReplySendingScreen,
} from "../../../../../../screens/product/viewer/comments-write-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsReplyRefusedScreen,
  sending: CommentsReplySendingScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Branch · Comments · Reply refused",
  description:
    "Comments — Mokly refused Cal's reply. The field keeps his text, and the shared write failure stands in the arrow's place at the box's end: the cause as an alert, Try again, which sends the reply again, and Details with Mokly's reference.",
  relatedDocs,
  tags: [...tags, "refused"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "sending"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "sending",
      title: "Branch · Comments · Reply posting",
      description:
        "Comments — Cal's reply posts: the field keeps the text, disabled, and the arrow widens to its working word, Replying…, with the busy spinner, so the reply cannot post twice. A screen reader hears Posting the reply. The text leaves the field when Mokly confirms the reply.",
      tags: [...tags, "pending"],
      props: { state: "sending" },
    },
  ],
});
