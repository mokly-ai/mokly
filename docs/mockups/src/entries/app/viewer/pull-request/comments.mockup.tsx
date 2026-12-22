import { defineScreen } from "@mokly/mokly";

import {
  CommentsMergedScreen,
  CommentsMergedThreadScreen,
} from "../../../../screens/product/viewer/comments-merged-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsMergedScreen,
  thread: CommentsMergedThreadScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Pull request · Comments · Merged",
  description:
    "Comments — pull request #1 merged, and its threads stay on it, read-only. The list and the pins show as on an open pull request, and the line This pull request was merged. Its comments are read-only. stands in the composer's place, so there is no new thread and no pick.",
  relatedDocs,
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
      title: "Pull request · Comments · Merged thread",
      description:
        "Comments — the hero's thread on the merged pull request: its status and its comments, with no Resolve, no Reply, and no Edit or Delete on Cal's own reply. The read-only line stands in the reply composer's place.",
      tags,
      props: { state: "thread" },
    },
  ],
});
