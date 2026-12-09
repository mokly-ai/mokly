import { defineScreen } from "@mokly/mokly";

import {
  OperatorOverviewEmptyScreen,
  OperatorOverviewErrorScreen,
  OperatorOverviewLoadingScreen,
  OperatorOverviewScreen,
} from "../../../screens/product/operator/overview-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OperatorOverviewScreen,
  empty: OperatorOverviewEmptyScreen,
  loading: OperatorOverviewLoadingScreen,
  error: OperatorOverviewErrorScreen,
};

export default defineScreen({
  title: "Overview",
  description:
    "Operator overview — the totals now: people, workspaces by plan, builds of the last 30 days by result, and billing and storage, with revenue left to the Stripe Dashboard; then the daily history, newest first. A phone adds the rows that open Users and Workspaces. Static controls depict the documented action; no live writes occur.",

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
    properties: { state: { enum: ["default", "empty", "loading", "error"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "empty",
      title: "Overview · Empty",
      description:
        "Operator overview — a fresh environment before the daily job has counted once: the operator's own account in the totals, and no daily counts yet. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Overview · Loading",
      description:
        "Operator overview — the overview read: every section keeps its heading and labels with a bar for each count, the history draws one placeholder row, and screen readers hear Loading the overview. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Overview · Error",
      description:
        "Operator overview — the overview read failed: Try again and the reference. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "error"],
      props: { state: "error" },
    },
  ],
});
