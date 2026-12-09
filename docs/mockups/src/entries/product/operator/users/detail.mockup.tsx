import { defineScreen } from "@mokly/mokly";

import {
  OperatorUserEmptyScreen,
  OperatorUserErrorScreen,
  OperatorUserLoadingScreen,
  OperatorUserNotFoundScreen,
  OperatorUserScreen,
} from "../../../../screens/product/operator/user-detail-screen";

/** The named screen component that each state draws. */
const screens = {
  default: OperatorUserScreen,
  empty: OperatorUserEmptyScreen,
  loading: OperatorUserLoadingScreen,
  error: OperatorUserErrorScreen,
  "not-found": OperatorUserNotFoundScreen,
};

export default defineScreen({
  title: "User",
  description:
    "Operator user — one account under its address: the GitHub login, the day it joined, the day it was last active, here Not recorded because Sam has not used a session since Mokly began to record the day, and its active sessions, then its workspaces and project grants with their roles. Each row opens that workspace. Static controls depict the documented action; no live writes occur.",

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
      title: "User · Empty",
      description:
        "Operator user — an account that signed up today, with no workspace or project grant yet. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "User · Loading",
      description:
        "Operator user — the account read: the address waits as a bar, the facts keep their labels, each list draws one placeholder row, and screen readers hear Loading this user. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "User · Error",
      description:
        "Operator user — the account read failed: Try again and the reference. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "error"],
      props: { state: "error" },
    },
    {
      slug: "not-found",
      title: "User · Not found",
      description:
        "Operator user — a user the API answers not-found for, because it never existed or was deleted: This user is unavailable, Back to users and the reference. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "operator", "error"],
      props: { state: "not-found" },
    },
  ],
});
