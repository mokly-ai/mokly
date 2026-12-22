import { defineScreen } from "@mokly/mokly";

import {
  CommentsDiscardScreen,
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
  discard: CommentsDiscardScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Branch · Comments · New thread",
  description:
    "Comments — Cal writes a new thread in the composer at the Comments tab's foot. Without a pick, the field says Comment on Home, and the arrow, Post comment, starts a thread on the whole screen. Pick a part starts the pick of a part on the stage. Every member who sees comments can start a thread.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "pick", "part", "posting", "discard"] },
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
      title: "Branch · Comments · Pick a part",
      description:
        "Comments — the pick runs, and Pick a part draws pressed. The prompt stands in the bar's centre, in the publication pill's place, and says Click a part to comment on it (Tap a part to comment on it on a phone), with Cancel. The compact bar leaves More out while the pick runs, so the prompt keeps its words. The bar stays above the stage and above a phone's sheet, so neither the live stage's cover nor the sheet hides the prompt, and the stage stays undimmed. A press on any element picks it. On a phone the sheet closes for the pick, the pins stay over the stage and the dock names Comments; the sheet opens again with the picked part.",
      tags,
      props: { state: "pick" },
    },
    {
      slug: "part",
      title: "Branch · Comments · Picked part",
      description:
        "Comments — Cal picked the heading of the first card, which lies in the card's component instance. Comment on offers Screen, Card · feature and Heading, with the card chosen, because a thread on an instance follows its part best. The draft's pin in Cal's colour marks the card, and the field says Add a comment.",
      tags,
      props: { state: "part" },
    },
    {
      slug: "posting",
      title: "Branch · Comments · Posting",
      description:
        "Comments — Post comment posts: the field keeps the text, disabled, and the arrow widens to its working word, Posting…, with the busy spinner, so the thread cannot post twice. A screen reader hears Posting the comment. The thread joins the list when Mokly confirms it; a refused post keeps the text, as a refused reply does.",
      tags: [...tags, "pending"],
      props: { state: "posting" },
    },
    {
      slug: "discard",
      title: "Branch · Comments · Discard the draft",
      description:
        "Comments — Cal chose another screen while his draft on the card was not sent. The tab asks Discard this draft? over the composer, which keeps the draft, with Keep writing and Discard. Keep writing keeps the draft, the screen and the publication; Discard drops the draft and opens the other screen.",
      tags,
      props: { state: "discard" },
    },
  ],
});
