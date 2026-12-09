import { defineScreen } from "@mokly/mokly";

import {
  OperatorUsersEmptyScreen,
  OperatorUsersErrorScreen,
  OperatorUsersLoadingScreen,
  OperatorUsersNoneScreen,
  OperatorUsersScreen,
} from "../../../../screens/product/operator/users-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OperatorUsersScreen,
  empty: OperatorUsersEmptyScreen,
  loading: OperatorUsersLoadingScreen,
  error: OperatorUsersErrorScreen,
  none: OperatorUsersNoneScreen,
};

export default defineScreen({
  title: "Users",
  description:
    "Operator users — every account, newest first: the address, the GitHub login, the workspace count, the day it joined and the day it was last active, or Not recorded where Mokly has no such day. Search by email, and Next page. Each row opens the account. Static controls depict the documented action; no live writes occur.",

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
      title: "Users · Empty",
      description:
        "Operator users — a search that matches no account keeps what was typed and offers Clear search. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Users · Loading",
      description:
        "Operator users — the list read: the search field, one row and the page control wait, and screen readers hear Loading users. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Users · Error",
      description:
        "Operator users — the list read failed: the search field stays, with Try again and the reference. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "error"],
      props: { state: "error" },
    },
    {
      slug: "none",
      title: "Users · None yet",
      description:
        "Operator users — a fresh environment: the list holds no record and no search is given, so it says “No users yet.” under the empty search field and offers no page. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "empty"],
      props: { state: "none" },
    },
  ],
});
