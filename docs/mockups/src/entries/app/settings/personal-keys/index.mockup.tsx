import { defineScreen } from "@mokly/mokly";

import {
  SettingsPersonalKeysEmptyScreen,
  SettingsPersonalKeysErrorScreen,
  SettingsPersonalKeysLoadingScreen,
  SettingsPersonalKeysScreen,
} from "../../../../screens/product/settings/personal-keys-pane";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsPersonalKeysScreen,
  empty: SettingsPersonalKeysEmptyScreen,
  loading: SettingsPersonalKeysLoadingScreen,
  error: SettingsPersonalKeysErrorScreen,
};

export default defineScreen({
  title: "Personal API keys",
  description:
    "Personal API keys — the reader's own keys, which act as the reader within the access chosen for each: each row's name, the start of its secret, what it may do, the one project a key is limited to, when it expires and when it was last used. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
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
      title: "Personal API keys · Empty",
      description:
        "Personal API keys — a reader with no key: one line and Create key. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Personal API keys · Loading",
      description:
        "Personal API keys — the keys read: a bar for the heading only a list with a key shows, a placeholder for its control and one placeholder row, and screen readers hear Loading personal API keys. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Personal API keys · Error",
      description:
        "Personal API keys — the keys could not load: the reference and Try again. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
  ],
});
