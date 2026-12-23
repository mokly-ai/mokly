import { defineScreen } from "@mokly/mokly";

import {
  SettingsSignedInAppsDesktopScreen,
  SettingsSignedInAppsEmptyScreen,
  SettingsSignedInAppsErrorScreen,
  SettingsSignedInAppsLoadingScreen,
  SettingsSignedInAppsScreen,
} from "../../../../screens/product/settings/signed-in-apps-pane";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsSignedInAppsScreen,
  empty: SettingsSignedInAppsEmptyScreen,
  loading: SettingsSignedInAppsLoadingScreen,
  error: SettingsSignedInAppsErrorScreen,
  desktop: SettingsSignedInAppsDesktopScreen,
};

export default defineScreen({
  title: "Signed-in apps",
  description:
    "Signed-in apps — each sign-in the reader allowed on the approval page, the most recently used first: the client, the device label it sent, what it may do and when it was last used, with Revoke behind each row's menu. The device label names the row and proves nothing. An outside app, such as Claude, Capy or Cursor, shows where its access goes in the device label's place: its domain, or An app on a computer for an app with no domain, because the list can be read on another computer. One that Mokly has not checked carries the Not verified badge beside its name. Static controls depict the documented action; no live writes occur.",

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
      state: { enum: ["default", "empty", "loading", "error", "desktop"] },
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
      title: "Signed-in apps · Empty",
      description:
        "Signed-in apps — no app holds a sign-in. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "empty"],
      props: { state: "empty" },
    },
    {
      slug: "loading",
      title: "Signed-in apps · Loading",
      description:
        "Signed-in apps — the list read: one placeholder row with a placeholder for its menu, and screen readers hear Loading signed-in apps. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "error",
      title: "Signed-in apps · Error",
      description:
        "Signed-in apps — the list could not load: the reference and Try again. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "error"],
      props: { state: "error" },
    },
    {
      slug: "desktop",
      title: "Signed-in apps · Desktop app",
      description:
        "Signed-in apps in the desktop app's window: the API marks the app's own sign-in as current, so its row says This app beside the client, because the CLI on the same computer has the same device label. A browser runs on its session, which is no row of the list, so the browser marks none. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "desktop"],
      props: { state: "desktop" },
    },
  ],
});
