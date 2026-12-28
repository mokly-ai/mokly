import { defineScreen } from "@mokly/mokly";

import {
  PaletteThreadsScreen,
  PaletteThreadsEmptyScreen,
  PaletteThreadsLoadingScreen,
  PaletteThreadsErrorScreen,
  PaletteThreadsSearchScreen,
} from "../../../../../../screens/product/viewer/palette-screens";

/** The named screen component that each state draws. */
const screens = {
  default: PaletteThreadsScreen,
  empty: PaletteThreadsEmptyScreen,
  loading: PaletteThreadsLoadingScreen,
  error: PaletteThreadsErrorScreen,
  search: PaletteThreadsSearchScreen,
};

export default defineScreen({
  title: "Threads",
  description:
    "Command palette · Threads — main and the project's threads, the newest activity first, then the branches and pull requests that belong to no thread. Opening one of those adds it as a thread, named after it. The thread the reader is on says Current, and the keys start on it. The pill opens the palette on this tab.",
  tags: ["product", "canvas", "viewer", "default"],
  useCasePaths: ["app/flows/browse", "app/flows/threads"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "search"] },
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
      title: "Threads · No match",
      description:
        "Threads with a query that matches no thread, branch or pull request.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Threads · Loading",
      description:
        "Threads while the list loads: each group draws one placeholder row under a bar.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Threads · Error",
      description: "Threads after the list could not load, with one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
    {
      slug: "search",
      title: "Threads · Search",
      description:
        "Threads with a query: the matching threads by title or branch, then the archived threads. Opening an archived thread restores it.",
      tags: ["product", "canvas", "viewer", "search"],
      props: { state: "search" },
    },
  ],
});
