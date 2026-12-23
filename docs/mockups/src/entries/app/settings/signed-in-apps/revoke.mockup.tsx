import { defineScreen } from "@mokly/mokly";

import { SettingsSignedInAppsMenuScreen } from "../../../../screens/product/settings/signed-in-apps-pane";
import {
  SettingsSignedInAppsRevokeCurrentScreen,
  SettingsSignedInAppsRevokeLoadingScreen,
  SettingsSignedInAppsRevokeOutsideScreen,
  SettingsSignedInAppsRevokeScreen,
} from "../../../../screens/product/settings/signed-in-apps-revoke";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsSignedInAppsRevokeScreen,
  loading: SettingsSignedInAppsRevokeLoadingScreen,
  menu: SettingsSignedInAppsMenuScreen,
  current: SettingsSignedInAppsRevokeCurrentScreen,
  outside: SettingsSignedInAppsRevokeOutsideScreen,
};

export default defineScreen({
  title: "Revoke a signed-in app",
  description:
    "Revoke a signed-in app — the question asked over the row it belongs to, naming the app and its device label. Revoking ends that sign-in at once. Static controls depict the documented action; no live writes occur.",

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
      state: { enum: ["default", "loading", "menu", "current", "outside"] },
    },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "loading",
      title: "Revoke a signed-in app · Working",
      description:
        "Revoke a signed-in app — the write in flight: the danger control is busy with Revoking…, Keep signed in waits disabled, and screen readers hear Revoking Mokly CLI. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "menu",
      title: "Revoke a signed-in app · Row actions",
      description:
        "Revoke a signed-in app — the row's own actions, open, with revoking named by what it does. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "menu"],
      props: { state: "menu" },
    },
    {
      slug: "current",
      title: "Revoke a signed-in app · This app",
      description:
        "Revoke a signed-in app — the desktop app's window revoking its own sign-in, over the row marked This app: the question warns that the reader signs out of this app. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "current"],
      props: { state: "current" },
    },
    {
      slug: "outside",
      title: "Revoke a signed-in app · Outside app",
      description:
        "Revoke a signed-in app — a connected outside app, Capy, over its row with the Not verified badge: Revoke Capy?, named by the app alone because it sent no device label, says that it stops working until the reader connects it again, and offers Revoke Capy and Keep signed in. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "outside"],
      props: { state: "outside" },
    },
  ],
});
