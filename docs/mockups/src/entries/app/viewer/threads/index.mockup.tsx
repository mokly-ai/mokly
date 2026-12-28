import { defineScreen } from "@mokly/mokly";

import {
  ThreadsEmptyScreen,
  ThreadsErrorScreen,
  ThreadsLoadingScreen,
  ThreadsScreen,
} from "../../../../screens/product/viewer/threads-screens";

/** The named screen component that each state draws. */
const screens = {
  default: ThreadsScreen,
  empty: ThreadsEmptyScreen,
  loading: ThreadsLoadingScreen,
  error: ThreadsErrorScreen,
};

export default defineScreen({
  title: "Threads",
  description:
    "Threads — the project's threads over the catalogue in the viewer's left panel: main first, then each thread with who started it, its title, and the time since its newest activity or the working glyph while Claude runs a turn. Cal's thread is open, and the pill names it and its branch. A phone holds the threads and the catalogue in one sheet.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  useCasePaths: ["app/flows/threads"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "empty", "loading", "error"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Threads · No threads",
      description:
        "Threads — a project with no thread: main alone, open, with its published screens. The Agent tab offers New thread.",
      tags: ["product", "canvas", "viewer", "threads", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Threads · Loading",
      description:
        "Threads — the read of the threads runs: main, then one placeholder row.",
      tags: ["product", "canvas", "viewer", "threads", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Threads · Error",
      description:
        "Threads — the threads could not load: main stays, with one line and Try again under it.",
      tags: ["product", "canvas", "viewer", "threads", "error"],
      props: { state: "error" },
    },
  ],
});
