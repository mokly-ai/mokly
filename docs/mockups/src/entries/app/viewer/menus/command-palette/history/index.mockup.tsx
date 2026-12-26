import { defineScreen } from "@mokly/mokly";

import {
  PaletteHistoryScreen,
  PaletteHistoryEmptyScreen,
  PaletteHistoryLoadingScreen,
  PaletteHistoryErrorScreen,
  PaletteHistoryOlderScreen,
} from "../../../../../../screens/product/viewer/palette-screens";

/** The named screen component that each state draws. */
const screens = {
  default: PaletteHistoryScreen,
  empty: PaletteHistoryEmptyScreen,
  loading: PaletteHistoryLoadingScreen,
  error: PaletteHistoryErrorScreen,
  older: PaletteHistoryOlderScreen,
};

export default defineScreen({
  title: "History",
  description:
    "Command palette · History — the commits of the open branch by day, Today, Yesterday and then the date, newest first. A row names the first line of the commit's message, its author and time, and its short SHA; the commit on the stage says Current, and the keys start on it. A row opens the branch at its commit: its stored screens where they exist, and its live screens otherwise; here a row whose commit no drawing shows is no link. The bar beneath offers the newest commit, which gets ready. No row has a dot or a state, except Build failed in the danger tone, which only a member sees: a link of its own to the build's details, beside the row's link. History in the bar opens the palette on this tab.",
  tags: ["product", "canvas", "viewer", "default"],
  useCasePaths: ["app/flows/browse"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "older"] },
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
      title: "History · Empty",
      description:
        "History of a branch with no earlier commit, which offers the Branches tab.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "History · Loading",
      description:
        "History while its read runs: one placeholder row in the commit row's shape, with a title, a line and a SHA, and no dot.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "History · Error",
      description: "History after its read failed, with one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
    {
      slug: "older",
      title: "History · Older commit",
      description:
        "History for a commit older than every commit of its page, which an old link opened: its row stands first, pinned, with its date and Current, and the page's commits follow by day. The bar beneath names the older commit and offers the newest one, and Close is no link, because no drawing shows that viewer.",
      tags: ["product", "canvas", "viewer", "default"],
      props: { state: "older" },
    },
  ],
});
