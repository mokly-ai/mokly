import { defineScreen } from "@mokly/mokly";

import {
  CommentsExpiredScreen,
  CommentsGuessScreen,
  CommentsNotHereScreen,
  CommentsPlaceScreen,
} from "../../../../../screens/product/viewer/comments-place-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsPlaceScreen,
  guess: CommentsGuessScreen,
  "not-here": CommentsNotHereScreen,
  expired: CommentsExpiredScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Branch · Comments · Places",
  description:
    "Comments — a later publication of Cal's branch, where the threads' parts are not all where they started. A thread follows its part across the publications of its branch. The hero's button is where it was, so its pin shows. The heading's place is a guess, so its pin carries a warning mark, its name says that the part may have moved, and its row says May have moved. This publication has no promo banner and no footer links, so their threads have no pin, and their rows show the absent part's glyph and say Not in this publication.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "guess", "not-here", "expired"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "guess",
      title: "Branch · Comments · Places · May have moved",
      description:
        "Comments — the heading's thread open. Its place is a guess: the note under its heading says This part may have moved., and the selected pin keeps its warning mark. Replies and Resolve stay.",
      tags,
      props: { state: "guess" },
    },
    {
      slug: "not-here",
      title: "Branch · Comments · Places · Not in this publication",
      description:
        "Comments — the promo banner's thread open. This publication has no banner, so the stage keeps its view, and the note under its heading says Not in this publication, with View original. View original opens the publication where the thread started, at its screen and view, with View latest in the bar. Replies and Resolve stay.",
      tags,
      props: { state: "not-here" },
    },
    {
      slug: "expired",
      title: "Branch · Comments · Places · Original expired",
      description:
        "Comments — the footer links' thread open. The publication where it started has expired, so the note under its heading says The original publication has expired., with no control. The thread keeps its comments, its replies and Resolve.",
      tags,
      props: { state: "expired" },
    },
  ],
});
