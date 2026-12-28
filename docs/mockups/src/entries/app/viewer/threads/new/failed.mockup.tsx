import { defineScreen } from "@mokly/mokly";

import {
  NewThreadFailedScreen,
  NewThreadLimitScreen,
  NewThreadNoStartScreen,
  NewThreadSignInScreen,
  NewThreadSpentScreen,
} from "../../../../../screens/product/viewer/new-thread-screens";

/** The named screen component that each state draws. */
const screens = {
  default: NewThreadFailedScreen,
  "no-start-branch": NewThreadNoStartScreen,
  limit: NewThreadLimitScreen,
  spent: NewThreadSpentScreen,
  "sign-in": NewThreadSignInScreen,
};

export default defineScreen({
  title: "New thread · Branch refused",
  description:
    "New thread — GitHub refused the new branch. The box keeps the title and the message, and Create thread reads Try again.",
  tags: ["product", "canvas", "viewer", "threads", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: {
        enum: ["default", "no-start-branch", "limit", "spent", "sign-in"],
      },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, { viewport }) => {
    const Screen = screens[state];
    return <Screen viewport={viewport} />;
  },
  variants: [
    {
      slug: "no-start-branch",
      title: "New thread · Start branch gone",
      description:
        "New thread — the start branch that Cal picked is no longer on GitHub. The box keeps the title and the message, and Create thread keeps its label, because only another branch helps.",
      tags: ["product", "canvas", "viewer", "threads", "no-start-branch"],
      props: { state: "no-start-branch" },
    },
    {
      slug: "limit",
      title: "New thread · Two turns running",
      description:
        "New thread — two branches run turns in the workspace, so the first message waits until one ends.",
      tags: ["product", "canvas", "viewer", "threads", "limit"],
      props: { state: "limit" },
    },
    {
      slug: "spent",
      title: "New thread · Session minutes spent",
      description:
        "New thread — the workspace has no session minutes left. The notice takes the message's place, and a title alone still creates the thread.",
      tags: ["product", "canvas", "viewer", "threads", "spent"],
      props: { state: "spent" },
    },
    {
      slug: "sign-in",
      title: "New thread · Sign in with GitHub again",
      description:
        "New thread — Mokly cannot use Cal's GitHub token, so it can make no branch. The sign-in notice takes the place of the fields.",
      tags: ["product", "canvas", "viewer", "threads", "sign-in"],
      props: { state: "sign-in" },
    },
  ],
});
