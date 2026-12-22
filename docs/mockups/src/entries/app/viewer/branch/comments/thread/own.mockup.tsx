import { defineScreen } from "@mokly/mokly";

import {
  CommentsConflictScreen,
  CommentsDeleteScreen,
  CommentsEditScreen,
  CommentsMenuScreen,
} from "../../../../../../screens/product/viewer/comments-write-screens";

/** The named screen component that each state draws. */
const screens = {
  default: CommentsEditScreen,
  delete: CommentsDeleteScreen,
  conflict: CommentsConflictScreen,
  menu: CommentsMenuScreen,
};

const relatedDocs = [
  "docs/protocol/cloud/product-mockups.md",
  "docs/protocol/cloud/screen-comments.md",
  "docs/protocol/cloud/product-copy.md",
];

const tags = ["product", "canvas", "viewer", "comments"];

export default defineScreen({
  title: "Branch · Comments · Edit",
  description:
    "Comments — Cal chose Edit in his own reply's menu: its text stands in an edit field in the reply's place, with Cancel and Save under it. Only the author of a comment edits it.",
  relatedDocs,
  tags,
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "delete", "conflict", "menu"] },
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
      title: "Branch · Comments · Delete",
      description:
        "Comments — Cal chose Delete in his own reply's menu. The reply's text stays, and under it the tab asks Delete this comment? with Cancel and Delete, because a deleted comment does not come back. An author deletes their own comments, also on a read-only thread, and a project admin deletes any comment.",
      tags,
      props: { state: "delete" },
    },
    {
      slug: "conflict",
      title: "Branch · Comments · Version conflict",
      description:
        "Comments — the thread changed after Cal opened his edit, so Mokly refused the save. The app read the thread again and kept Cal's text in the field; above Save, the tab says This thread changed. Check your text, then save again., with Details and Mokly's reference under Save.",
      tags: [...tags, "refused"],
      props: { state: "conflict" },
    },
    {
      slug: "menu",
      title: "Branch · Comments · Comment menu",
      description:
        "Comments — Cal opened the quiet three-dot menu of his own reply: Edit, and Delete in the danger tone. A desktop drops the menu from its trigger; a phone opens it as a sheet titled with the author's name. The menu of another person's comment holds Delete alone, because Cal is an owner.",
      tags,
      props: { state: "menu" },
    },
  ],
});
