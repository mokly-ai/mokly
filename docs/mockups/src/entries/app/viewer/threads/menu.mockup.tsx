import { defineScreen } from "@mokly/mokly";

import {
  ThreadBranchScreen,
  ThreadMenuScreen,
  ThreadRenameScreen,
} from "../../../../screens/product/viewer/thread-menu-screens";

/** The named screen component that each state draws. */
const screens = {
  default: ThreadMenuScreen,
  rename: ThreadRenameScreen,
  branch: ThreadBranchScreen,
};

export default defineScreen({
  title: "Thread menu",
  description:
    "Thread menu — the three-dot control of a thread's row opened Rename, Change branch and Archive. A phone opens the menu as a bottom sheet.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  useCasePaths: ["app/flows/threads"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "rename", "branch"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "rename",
      title: "Thread menu · Rename",
      description:
        "Thread menu — Rename opened the title's field in the thread's own row. Enter keeps the new title, and Escape the old one. The branch keeps its name.",
      tags: ["product", "canvas", "viewer", "threads", "rename"],
      props: { state: "rename" },
    },
    {
      slug: "branch",
      title: "Thread menu · Change branch",
      description:
        "Thread menu — Change branch opened the project's branches with the thread's own checked. A branch of another thread names that thread and cannot be chosen.",
      tags: ["product", "canvas", "viewer", "threads", "branch"],
      props: { state: "branch" },
    },
  ],
});
