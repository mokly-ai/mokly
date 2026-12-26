import { defineScreen } from "@mokly/mokly";

import {
  ViewerSwitcherEmptyScreen,
  ViewerSwitcherErrorScreen,
  ViewerSwitcherLoadingScreen,
  ViewerSwitcherNoBranchesScreen,
  ViewerSwitcherScreen,
} from "../../../../screens/product/viewer/switcher-screen";

/** The named screen component that each state draws. */
const screens = {
  default: ViewerSwitcherScreen,
  empty: ViewerSwitcherEmptyScreen,
  loading: ViewerSwitcherLoadingScreen,
  error: ViewerSwitcherErrorScreen,
  "no-branches": ViewerSwitcherNoBranchesScreen,
};

export default defineScreen({
  title: "Switcher",
  description:
    "Switcher — the search leads the panel, then branches with the default first, then pull requests. A row names its reference, a short SHA where it has one, and no state; the branch Cal reads says Current. A row opens its reference, as the row rule of build navigation gives: a branch with nothing ready, such as alex/bun-migration, opens the start of its view sandbox.",
  tags: ["product", "canvas", "viewer", "default"],
  useCasePaths: ["app/flows/browse"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "no-branches"] },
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
      title: "Switcher · Empty",
      description: "Switcher — a search that matches no reference.",
      tags: ["product", "canvas", "viewer", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Switcher · Loading",
      description:
        "Switcher — the references load over the viewer: the search is disabled, and each group draws one placeholder row under a bar, because only a group with references shows its label.",
      tags: ["product", "canvas", "viewer", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Switcher · Error",
      description:
        "Switcher — the references could not load and offer one retry.",
      tags: ["product", "canvas", "viewer", "error"],
      props: { state: "error" },
    },
    {
      slug: "no-branches",
      title: "Switcher · No branches yet",
      description:
        "Switcher — a project Mokly has not observed a repository for has no branches and no pull requests, which is the state every reader is in during onboarding. It is not the empty search beside it: only one of the two has a search to clear. Setting publishing up is an administrator's action, so only an administrator is offered it.",
      tags: ["product", "canvas", "viewer", "no-branches"],
      props: { state: "no-branches" },
    },
  ],
});
