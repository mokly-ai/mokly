import { defineScreen } from "@mokly/mokly";

import { SettingsProjectKeysMenuScreen } from "../../../../screens/product/settings/project-keys-pane";
import {
  SettingsProjectKeysRevokeLoadingScreen,
  SettingsProjectKeysRevokeScreen,
} from "../../../../screens/product/settings/project-keys-revoke";

/** The named screen component that each state draws. */
const screens = {
  default: SettingsProjectKeysRevokeScreen,
  loading: SettingsProjectKeysRevokeLoadingScreen,
  menu: SettingsProjectKeysMenuScreen,
};

export default defineScreen({
  title: "Revoke a project key",
  description:
    "Revoke a project key — the question asked over the row it belongs to, with what stops when the key ends. Static controls depict the documented action; no live writes occur.",

  relatedDocs: [
    "docs/protocol/cloud/product-mockups.md",
    "docs/protocol/cloud/settings-dialog.md",
  ],
  tags: ["product", "folio", "settings", "default"],
  propSchema: {
    type: "object",
    additionalProperties: false,
    required: ["state"],
    properties: { state: { enum: ["default", "loading", "menu"] } },
  } as const,
  props: { state: "default" },
  render: ({ state }, context) => {
    const Screen = screens[state];
    return <Screen viewport={context.viewport} />;
  },
  variants: [
    {
      slug: "loading",
      title: "Revoke a project key · Working",
      description:
        "Revoke a project key — the write in flight: Revoke key is busy with Revoking…, Keep key waits disabled, and screen readers hear Revoking key. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "loading"],
      props: { state: "loading" },
    },
    {
      slug: "menu",
      title: "Revoke a project key · Row actions",
      description:
        "Revoke a project key — the row's own actions, open, with revoking named by what it does. Static controls depict the documented action; no live writes occur.",
      tags: ["product", "folio", "settings", "menu"],
      props: { state: "menu" },
    },
  ],
});
