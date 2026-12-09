import { defineScreen } from "@mokly/mokly";

import {
  OperatorWorkspacesEmptyScreen,
  OperatorWorkspacesErrorScreen,
  OperatorWorkspacesLoadingScreen,
  OperatorWorkspacesNoneScreen,
  OperatorWorkspacesScreen,
} from "../../../../screens/product/operator/workspaces-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OperatorWorkspacesScreen,
  empty: OperatorWorkspacesEmptyScreen,
  loading: OperatorWorkspacesLoadingScreen,
  error: OperatorWorkspacesErrorScreen,
  none: OperatorWorkspacesNoneScreen,
};

export default defineScreen({
  title: "Workspaces",
  description:
    "Operator workspaces — every workspace, newest first: the name, the address, members, projects, the day it was created and its plan. Search by name or address, and Next page. Each row opens the workspace. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/folio-chrome.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "operator", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error", "none"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Workspaces · Empty",
      description:
        "Operator workspaces — a search that matches no workspace keeps what was typed and offers Clear search. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Workspaces · Loading",
      description:
        "Operator workspaces — the list read: the search field, one row and the page control wait, and screen readers hear Loading workspaces. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Workspaces · Error",
      description:
        "Operator workspaces — the list read failed: the search field stays, with Try again and the reference. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "error"],
      props: { state: "error" },
    },
    {
      slug: "none",
      title: "Workspaces · None yet",
      description:
        "Operator workspaces — a fresh environment: the list holds no record and no search is given, so it says “No workspaces yet.” under the empty search field and offers no page. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "empty"],
      props: { state: "none" },
    },
  ],
});
