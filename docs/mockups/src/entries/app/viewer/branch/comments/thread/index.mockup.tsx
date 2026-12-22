import { defineScreen } from "@mokly/mokly";

import {
  CommentsDeletedThreadScreen,
  CommentsElementThreadScreen,
  CommentsResolvedThreadScreen,
  CommentsScreenThreadScreen,
  CommentsThreadScreen,
} from "../../../../../../screens/product/viewer/comments-thread-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsThreadScreen,
  element: CommentsElementThreadScreen,
  screen: CommentsScreenThreadScreen,
  resolved: CommentsResolvedThreadScreen,
  deleted: CommentsDeletedThreadScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Branch · Comments · Thread",
  description:
    "Comments — Cal opened Maya Chen's thread on the hero's button, and the thread takes the list's place in the Comments tab. Its line holds ← Comments, the way back to the list, and Resolve. Its heading names the part, Button · hero, with the instance glyph and its view, Mobile · Light. The comments follow oldest first, each with its author's avatar, name and age, whose tooltip gives the whole time. Cal is an owner, so each comment carries the quiet three-dot menu: Edit and Delete on his own reply, Delete alone on Maya's and Sam's. The reply composer waits at the tab's foot: Reply, with the arrow. The stage moved to the frame of Mobile · Light, where the part is, and the thread's pin draws selected, with an outline round its part.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "element", "screen", "resolved", "deleted"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "element",
      title: "Branch · Comments · Thread on an element",
      description:
        "Comments — Alex's thread on the heading, an element of Desktop · Light rather than a component instance, so the heading names it Heading, with the element glyph. The stage moved to the desktop view. On a phone the stage hides that view, so the thread says This view is hidden., with Show it.",
      tags,
      props: { state: "element" },
    },
    {
      slug: "screen",
      title: "Branch · Comments · Thread on the screen",
      description:
        "Comments — Sam's thread on the whole screen. It has no pin, so the stage keeps its view, and the heading names it Whole screen, with no view.",
      tags,
      props: { state: "screen" },
    },
    {
      slug: "resolved",
      title: "Branch · Comments · Resolved thread",
      description:
        "Comments — the resolved thread on the first card: the line says Resolved beside Reopen, which stands in Resolve's place, so the state reads without the button. The thread author and the project's admins resolve and reopen a thread; Cal is the owner.",
      tags,
      props: { state: "resolved" },
    },
    {
      slug: "deleted",
      title: "Branch · Comments · Deleted comment",
      description:
        "Comments — Maya Chen deleted her first comment after Sam and Cal answered it. Its place stays as one muted line, Comment deleted, without its author or its time, so the replies keep their sense. The thread keeps Maya Chen as its author, so its row and its pin still name her. Deleting the only comment of a thread deletes the thread.",
      tags,
      props: { state: "deleted" },
    },
  ],
});
