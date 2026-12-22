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
  title: "Branch · Comments",
  description:
    "Comments — the right panel shows its Comments tab, a host tab between Changes and Agent. The filter offers Open 4, Resolved 1 and All 5, with Open chosen. The list holds the open threads of Home, newest first: Maya Chen's on the hero's button, a component instance of Mobile · Light; Alex's on the heading, an element of Desktop · Light; Sam's on the whole screen; and Alex's on a promo banner that this publication does not have. Each row is one link that opens its thread, and shows its author, its age, its first comment, its part with its view, and the faces of the people who replied with the count of the replies. Each thread on a part has a pin in its author's colour over its part, which names the author and the part; a thread on the screen or on an absent part has none. The pins show while the tab is current. The composer of a new thread waits at the tab's foot: Comment on Home, Pick a part, and the arrow, Post comment. On a phone the tab shows in the panel's sheet, the stage shows Mobile · Light, and the heading's row marks Desktop · Light as hidden, so only the hero's pin shows above the sheet.",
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
      title: "Branch · Comments · Empty",
      description:
        "Comments — Home has no thread yet: every count of the filter reads 0, the list says No comments yet in one line, over the composer, and the stage draws no pin. A screen with threads but none in the chosen state says No open comments or No resolved comments.",
      tags: [...tags, "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Branch · Comments · Loading",
      description:
        "Comments — the read of Home's threads runs, as when the tab opens: the filter's counts and one row stand in their placeholder form, and a screen reader hears Reading comments…. The pins show when the read answers.",
      tags: [...tags, "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Branch · Comments · Failed read",
      description:
        "Comments — the read of Home's threads failed. The filter draws no counts, and the tab says Comments couldn’t load as an alert, with Try again, which reads the list again, and Details with Mokly's reference. The composer stays, so a new comment can still post.",
      tags: [...tags, "error"],
      props: { state: "error" },
    },
    {
      slug: "resolved",
      title: "Branch · Comments · Resolved",
      description:
        "Comments — the filter is on Resolved: the list holds Maya Chen's thread on the first card, which Cal answered and resolved, and the stage draws its pin alone.",
      tags,
      props: { state: "resolved" },
    },
  ],
});
