import { defineScreen } from "@mokly/mokly";

import {
  CommentsConflictScreen,
  CommentsDeleteScreen,
  CommentsEditScreen,
} from "../../../../../../screens/product/viewer/comments-write-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsEditScreen,
  delete: CommentsDeleteScreen,
  conflict: CommentsConflictScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Standalone · Comments · Edit",
  description:
    "Comments — Cal pressed Edit on his own reply: its text stands in an edit field in the reply's place, with Cancel and Save under it. Only the author of a comment edits it.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "delete", "conflict"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "delete",
      title: "Standalone · Comments · Delete",
      description:
        "Comments — Cal pressed Delete on his own reply. The reply's text stays, and under it the panel asks Delete this comment? with Cancel and Delete, because a deleted comment does not come back.",
      tags,
      props: { state: "delete" },
    },
    {
      slug: "conflict",
      title: "Standalone · Comments · Version conflict",
      description:
        "Comments — the thread changed after Cal opened his edit, so Mokly refused the save. The app read the thread again and kept Cal's text in the field; above Save, the panel says This thread changed. Check your text, then save again., with Details and Mokly's reference under Save.",
      tags: [...tags, "refused"],
      props: { state: "conflict" },
    },
  ],
});
