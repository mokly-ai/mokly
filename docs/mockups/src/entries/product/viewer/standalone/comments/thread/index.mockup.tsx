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
  title: "Standalone · Comments · Thread",
  description:
    "Comments — Cal opened Maya's thread on the hero's button. The panel's head leads back to the list and names the part, Button · hero, with the instance glyph. The thread draws its status, Resolve, and its comments in the order they were written, each with its author and its age, whose tooltip gives the whole time. Cal's own reply carries Edit and Delete; Maya's and Sam's carry none. The reply composer waits at the panel's foot. The stage moved to the phone view, where the part is, and the thread's pin draws selected, with an outline round its part.",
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
      title: "Standalone · Comments · Thread on an element",
      description:
        "Comments — Alex's thread on the heading, an element of the desktop view rather than a component instance, so the head names it Heading, with the element glyph. The stage moved to the desktop view.",
      tags,
      props: { state: "element" },
    },
    {
      slug: "screen",
      title: "Standalone · Comments · Thread on the screen",
      description:
        "Comments — Sam's thread on the whole screen. It has no pin, so the stage keeps its view, and the head names it Screen.",
      tags,
      props: { state: "screen" },
    },
    {
      slug: "resolved",
      title: "Standalone · Comments · Resolved thread",
      description:
        "Comments — the resolved thread on the first card: the status says Resolved, and Reopen stands in Resolve's place. The thread author and the project's admins resolve and reopen a thread; Cal is the owner.",
      tags,
      props: { state: "resolved" },
    },
    {
      slug: "deleted",
      title: "Standalone · Comments · Deleted comment",
      description:
        "Comments — Maya deleted her first comment after Sam and Cal answered it. Its place stays as one muted line, Comment deleted, without its author or its text, so the replies keep their sense. Deleting the only comment of a thread deletes the thread.",
      tags,
      props: { state: "deleted" },
    },
  ],
});
