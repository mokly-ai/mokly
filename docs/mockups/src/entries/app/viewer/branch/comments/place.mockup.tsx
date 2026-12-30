import { defineScreen } from "@mokly/mokly";

import {
  CommentsGuessScreen,
  CommentsNotHereScreen,
  CommentsPlaceScreen,
} from "../../../../../screens/product/viewer/comments-place-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsPlaceScreen,
  guess: CommentsGuessScreen,
  "not-here": CommentsNotHereScreen,
};

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Branch · Comments · Places",
  description:
    "Comments — a later publication of Cal's branch, where the conversations' parts are not all where they started. A conversation follows its part across the publications of its branch. The hero's button is where it was, so its pin shows. The heading's place is a guess, so its pin carries a warning mark, its name says that the part may have moved, and its row says May have moved. This publication has no promo banner, so its conversation has no pin, and its row shows the absent part's glyph and says Not on this screen.",
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "guess", "not-here"] },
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
        "Comments — the heading's conversation open. Its place is a guess: the note under its heading says This part may have moved., and the selected pin keeps its warning mark. Replies and Resolve stay.",
      tags,
      props: { state: "guess" },
    },
    {
      slug: "not-here",
      title: "Branch · Comments · Places · Not on this screen",
      description:
        "Comments — the promo banner's conversation open. This publication has no banner, so the stage keeps its view, and the note under its heading says Not on this screen, with View original. View original opens the branch at the commit where the conversation started, on its screen and view. Replies and Resolve stay.",
      tags,
      props: { state: "not-here" },
    },
  ],
});
