import { defineScreen } from "@mokly/mokly";

import {
  CommentsNewScreen,
  CommentsPartScreen,
  CommentsPickScreen,
  CommentsPostingScreen,
} from "../../../../../screens/product/viewer/comments-new-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsNewScreen,
  pick: CommentsPickScreen,
  part: CommentsPartScreen,
  posting: CommentsPostingScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Standalone · Comments · New thread",
  description:
    "Comments — Cal writes a new thread in the composer at the panel's foot. Without a pick, the field says Comment on this screen, and Comment starts a thread on the whole screen. Pick a part, the pointer glyph beside Comment, starts the pick of a part on the stage. Every member who sees comments can start a thread.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "pick", "part", "posting"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "pick",
      title: "Standalone · Comments · Pick a part",
      description:
        "Comments — the pick runs, and Pick a part draws pressed. The prompt at the top of the stage says Click a part to comment on it (Tap on a phone), with Cancel, and leaves the stage undimmed. A press on any element picks it. On a phone the panel steps aside for the pick and comes back with the picked part.",
      tags,
      props: { state: "pick" },
    },
    {
      slug: "part",
      title: "Standalone · Comments · Picked part",
      description:
        "Comments — Cal picked the heading of the first card, which lies in the card's component instance. Comment on offers Screen, Card · feature and Heading, with the card chosen, because a thread on an instance follows its part best. The draft's pin marks the card, and the field says Add a comment.",
      tags,
      props: { state: "part" },
    },
    {
      slug: "posting",
      title: "Standalone · Comments · Posting",
      description:
        "Comments — Comment posts: the field keeps the text, disabled, and Comment shows its working word, Posting…, so the thread cannot post twice. A screen reader hears Posting the comment. The thread joins the list when Mokly confirms it; a refused post keeps the text, as a refused reply does.",
      tags: [...tags, "pending"],
      props: { state: "posting" },
    },
  ],
});
