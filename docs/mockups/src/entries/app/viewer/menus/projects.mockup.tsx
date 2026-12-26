import { defineScreen } from "@mokly/mokly";

import {
  ViewerProjectsEmptyScreen,
  ViewerProjectsErrorScreen,
  ViewerProjectsLoadingScreen,
  ViewerProjectsNoMatchScreen,
  ViewerProjectsScreen,
} from "../../../../screens/product/viewer/projects-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerProjectsScreen,
  empty: ViewerProjectsEmptyScreen,
  loading: ViewerProjectsLoadingScreen,
  error: ViewerProjectsErrorScreen,
  "no-match": ViewerProjectsNoMatchScreen,
};

export default defineScreen({
  title: "Projects",
  description:
    "Projects — a search over the workspaces and their projects, with Create project and Create workspace. The project the reader is in says Current, and the arrows and Enter of the search start on it.",
  tags: ["product", "canvas", "viewer", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "no-match"] },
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
      title: "Projects · Empty",
      description: "Projects — a workspace with no project yet.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Projects · Loading",
      description:
        "Projects — the panel loads over the viewer: one workspace group with its name and accounts as bars, one placeholder row and its settings control as a placeholder, and Create project and Create workspace disabled.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Projects · Error",
      description: "Projects — the list could not load and offers one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
    {
      slug: "no-match",
      title: "Projects · No match",
      description:
        "Projects — the search matches no project, and Create project and Create workspace stay.",
      tags: ["product", "canvas", "viewer", "default"],
      props: { state: "no-match" },
    },
  ],
});
