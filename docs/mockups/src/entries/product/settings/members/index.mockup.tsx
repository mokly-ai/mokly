import { defineScreen } from "@mokly/mokly";

import {
  SettingsMembersEmptyScreen,
  SettingsMembersErrorScreen,
  SettingsMembersLoadingScreen,
  SettingsMembersScreen,
} from "../../../../screens/product/settings/members-pane";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsMembersScreen,
  empty: SettingsMembersEmptyScreen,
  loading: SettingsMembersLoadingScreen,
  error: SettingsMembersErrorScreen,
};

export default defineScreen({
  title: "Members",
  description:
    "Members — everyone in the workspace, then each pending invitation, in one list. Invite opens the invite modal, and each row's three-dot menu holds its actions. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: {
      state: { enum: ["default", "empty", "loading", "error"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  useCasePaths: ["flows/product-invitation"],
  variants: [
    {
      slug: "empty",
      title: "Members · Empty",
      description:
        "Members — the reader alone in the workspace with no invitation: their own row and Invite. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Members · Loading",
      description:
        "Members — the members read: the heading stays, Invite waits disabled, one placeholder row stands for the list with a placeholder for its menu, and screen readers hear Loading members. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Members · Error",
      description:
        "Members — error scenario. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
  ],
});
