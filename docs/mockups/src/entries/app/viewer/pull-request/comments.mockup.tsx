import { defineScreen } from "@mokly/mokly";

import {
  CommentsClosedPullScreen,
  CommentsMergedScreen,
  CommentsMergedThreadScreen,
} from "../../../../screens/product/viewer/comments-merged-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsMergedScreen,
  thread: CommentsMergedThreadScreen,
  closed: CommentsClosedPullScreen,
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
    "Comments — pull request #1 merged, and its threads stay on it, read-only. The Comments tab's list and the pins show as on an open pull request, and the line This pull request was merged. It takes no new comments. stands in the composer's place, so there is no new thread and no pick.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "thread", "closed"] },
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
        "Comments — the hero's thread on the merged pull request: its line holds the way back alone, with no Resolve, and its comments draw no Edit. Each comment's menu keeps Delete, because an author deletes their own comments and Cal, an owner, deletes any comment, also on a read-only thread. The merged line stands in the reply composer's place.",
      tags,
      props: { state: "thread" },
    },
    {
      slug: "closed",
      title: "Pull request · Comments · Closed",
      description:
        "Comments — pull request #1 closed without a merge. Its threads stay, read-only, and the line This pull request is closed. It takes no new comments. stands in the composer's place.",
      tags,
      props: { state: "closed" },
    },
  ],
});
