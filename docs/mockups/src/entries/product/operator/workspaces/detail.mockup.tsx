import { defineScreen } from "@mokly/mokly";

import {
  OperatorWorkspaceEmptyScreen,
  OperatorWorkspaceErrorScreen,
  OperatorWorkspaceLoadingScreen,
  OperatorWorkspaceNotFoundScreen,
  OperatorWorkspaceScreen,
} from "../../../../screens/product/operator/workspace-detail-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OperatorWorkspaceScreen,
  empty: OperatorWorkspaceEmptyScreen,
  loading: OperatorWorkspaceLoadingScreen,
  error: OperatorWorkspaceErrorScreen,
  "not-found": OperatorWorkspaceNotFoundScreen,
};

export default defineScreen({
  title: "Workspace",
  description:
    "Operator workspace — one workspace under its name: address, plan, subscription state, editor and collaborator seats and creation day, with its customer in the Stripe Dashboard; then members with roles, GitHub accounts, projects with visibility and last publication, and recent builds and publications. Records only, never what a project published. Static controls depict the documented action; no live writes occur.",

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
      state: { enum: ["default", "empty", "loading", "error", "not-found"] },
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
      title: "Workspace · Empty",
      description:
        "Operator workspace — a free workspace with its owner and no project, GitHub account, build or publication yet. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Workspace · Loading",
      description:
        "Operator workspace — the workspace read: the name waits as a bar, the facts take the free form with a bar for each value, each list and table draws one placeholder row, and screen readers hear Loading this workspace. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Workspace · Error",
      description:
        "Operator workspace — the workspace read failed: Try again and the reference. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "error"],
      props: { state: "error" },
    },
    {
      slug: "not-found",
      title: "Workspace · Not found",
      description:
        "Operator workspace — a workspace the API answers not-found for, because it never existed or was deleted: This workspace is unavailable, Back to workspaces and the reference. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "error"],
      props: { state: "not-found" },
    },
  ],
});
