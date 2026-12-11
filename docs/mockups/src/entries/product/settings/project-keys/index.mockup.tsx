import { defineScreen } from "@mokly/mokly";

import {
  SettingsProjectKeysEmptyScreen,
  SettingsProjectKeysErrorScreen,
  SettingsProjectKeysLoadingScreen,
  SettingsProjectKeysMemberScreen,
  SettingsProjectKeysScreen,
} from "../../../../screens/product/settings/project-keys-pane";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsProjectKeysScreen,
  empty: SettingsProjectKeysEmptyScreen,
  loading: SettingsProjectKeysLoadingScreen,
  error: SettingsProjectKeysErrorScreen,
  member: SettingsProjectKeysMemberScreen,
};

export default defineScreen({
  title: "Project API keys",
  description:
    "Project API keys — the keys that act for this project, in place of publishing tokens: each row's name, the start of its secret, what it may do, when it expires and when it was last used. The first key came from the project's publishing token, so it only publishes and never expires. Only project admins draw Create key and the row menus. Static controls depict the documented action; no live writes occur.",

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
      state: { enum: ["default", "empty", "loading", "error", "member"] },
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
      title: "Project API keys · Empty",
      description:
        "Project API keys — a project with no key: one line and Create key. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Project API keys · Loading",
      description:
        "Project API keys — the keys read: a bar for the heading only a list with a key shows, a placeholder for its control and one placeholder row, and screen readers hear Loading project API keys. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Project API keys · Error",
      description:
        "Project API keys — the keys could not load: the reference and Try again. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
    {
      slug: "member",
      title: "Project API keys · Member",
      description:
        "Project API keys — read by a member: the same keys with no Create key and no row menus, because only a project admin makes or revokes a key. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "member"],
      props: { state: "member" },
    },
  ],
});
